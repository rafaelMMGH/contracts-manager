/**
 * Runs against a real, disposable database:
 *   TEST_DATABASE_URL=postgresql://localhost:5432/some_scratch_db npm test
 * Skipped when the variable is not set.
 */
import { randomUUID } from 'crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Hoisted above the imports, so Prisma can never open the development database.
const url = vi.hoisted(() => {
  const test = process.env.TEST_DATABASE_URL
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED = test || 'postgresql://disabled.invalid/none'
  return test
})

const state = vi.hoisted(() => ({ userId: '', deletedBlobs: [] as string[] }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/requireUserId', () => ({ requireUserId: async () => state.userId }))
vi.mock('@vercel/blob', () => ({
  del: async (paths: string[]) => void state.deletedBlobs.push(...paths),
}))

import {
  createDraft,
  deleteDraft,
  reopenContract,
  saveLeaseTerms,
  signContract,
  terminateContract,
  undoTermination,
} from '@/app/(dashboard)/contracts/actions'
import { createHouse, deleteHouse, updateHouse } from '@/app/(dashboard)/houses/actions'
import { deleteOwner } from '@/app/(dashboard)/owners/actions'
import { deleteTenant } from '@/app/(dashboard)/tenants/actions'
import { getAttentionItems } from '@/lib/attentionQueue'
import { getContractsIndex } from '@/lib/contractsIndex'
import { getDesktopKpis } from '@/lib/desktopKpis'
import { leaseEnd, leaseToday, plusDays, renewalStart } from '@/lib/leaseRules'
import { loginLimiter } from '@/lib/loginLimit'
import { getMobileHouses } from '@/lib/mobileHouses'
import { prisma } from '@/lib/prisma'
import { hitRateLimit } from '@/lib/rateLimit'

const address = { street: 'Calle', number: '1', colony: 'Centro', city: 'Tuxtla', state: 'Chiapas', zipCode: '29000' }

async function account() {
  const user = await prisma.user.create({ data: { email: `${randomUUID()}@test.mx`, password: 'x' } })
  const userId = user.id
  const owner = await prisma.owner.create({ data: { userId, name: 'Dueño', phone: '1', address: 'x' } })
  const house = await prisma.house.create({
    data: {
      userId,
      ownerId: owner.id,
      ...address,
      images: { create: { url: 'https://x/a.jpg', pathname: `houses/${userId}/a.jpg` } },
    },
  })
  const tenant = await prisma.tenant.create({ data: { userId, fullName: 'Inquilino', phone: '1' } })
  return { userId, ownerId: owner.id, houseId: house.id, tenantId: tenant.id }
}

function form(values: Record<string, string>) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(values)) fd.set(k, v)
  return fd
}

const lease = (houseId: string, tenantId: string, startDate = '2030-01-01', deadline = '12') =>
  form({
    houseId, tenantId, startDate, deadline, startDateDay: '1',
    rentPrice: '5000', depositPrice: '5000', witnessName: 'A', witness2Name: 'B',
  })

const todayStr = () => leaseToday().toISOString().slice(0, 10)

/** The usual flows, as the screens run them. */
async function createContract(fd: FormData) {
  const draft = await createDraft(fd)
  return draft.ok ? signContract(draft.id, todayStr()) : draft
}
async function updateContract(id: string, fd: FormData) {
  await reopenContract(id, 'Corrección')
  const saved = await saveLeaseTerms(id, fd)
  return saved.ok ? signContract(id, todayStr()) : saved
}
const cancelContract = (id: string) => terminateContract(id, todayStr(), 'Cancelado')

async function sign(...args: Parameters<typeof lease>) {
  const result = await createContract(lease(...args))
  if (!result.ok) throw new Error(result.error)
  return result.id
}

const houseForm = (ownerId: string) =>
  form({ ownerId, name: 'Casa', ...address, latitude: '16.7', longitude: '-93.1', propertyType: 'RESIDENTIAL', status: 'AVAILABLE' })

describe.skipIf(!url)('account safety (database)', () => {
  let me: Awaited<ReturnType<typeof account>>
  let other: Awaited<ReturnType<typeof account>>

  beforeEach(async () => {
    ;[me, other] = await Promise.all([account(), account()])
    state.userId = me.userId
    state.deletedBlobs = []
  })

  it("rejects leases that use another account's property or tenant", async () => {
    await expect(createContract(lease(other.houseId, me.tenantId))).rejects.toThrow('no encontrado')
    await expect(createContract(lease(me.houseId, other.tenantId))).rejects.toThrow('no encontrado')
    await expect(createContract(lease('', me.tenantId))).rejects.toThrow('no encontrado')

    const id = await sign(me.houseId, me.tenantId)
    await expect(updateContract(id, lease(other.houseId, me.tenantId))).rejects.toThrow('no encontrado')

    expect(await prisma.contract.count({ where: { userId: me.userId } })).toBe(1)
    const untouched = await prisma.house.findUniqueOrThrow({ where: { id: other.houseId } })
    expect(untouched.status).toBe('AVAILABLE')
  })

  it("rejects properties that use another account's owner", async () => {
    await expect(createHouse(houseForm(other.ownerId))).rejects.toThrow('no encontrado')
    await expect(updateHouse(me.houseId, houseForm(other.ownerId))).rejects.toThrow('no encontrado')
    await createHouse(houseForm(me.ownerId))
    expect(await prisma.house.count({ where: { userId: me.userId } })).toBe(2)
  })

  it('keeps the photos when a property with ended leases is not deleted', async () => {
    const id = await sign(me.houseId, me.tenantId)
    await cancelContract(id)

    expect(await deleteHouse(me.houseId)).toEqual({ ok: false, code: 'HAS_CONTRACTS' })
    expect(state.deletedBlobs).toEqual([])
    expect(await prisma.houseImage.count({ where: { houseId: me.houseId } })).toBe(1)
    expect(await deleteTenant(me.tenantId)).toBe(false)
  })

  it('deletes records without history, and their photos', async () => {
    expect(await deleteOwner(me.ownerId)).toBe(false)
    expect(await deleteHouse(me.houseId)).toEqual({ ok: true })
    expect(state.deletedBlobs).toEqual([`houses/${me.userId}/a.jpg`])
    expect(await deleteOwner(me.ownerId)).toBe(true)
    expect(await deleteTenant(me.tenantId)).toBe(true)
  })

  it('blocks the sixth failed login, only for that account and network', async () => {
    const email = `${randomUUID()}@test.mx`
    const ip = randomUUID()
    const tries = await Promise.all(Array.from({ length: 8 }, () => loginLimiter(email, ip).allow()))
    expect(tries.filter(Boolean)).toHaveLength(5)
    expect(await loginLimiter(email.toUpperCase(), ip).allow()).toBe(false)
    expect(await loginLimiter(email, randomUUID()).allow()).toBe(true)
    expect(await loginLimiter('someone@else.mx', ip).allow()).toBe(true)
  })

  it('starts over after a successful login or when the window ends', async () => {
    const limiter = loginLimiter(`${randomUUID()}@test.mx`, randomUUID())
    for (let i = 0; i < 5; i++) await limiter.allow()
    await limiter.succeeded()
    expect(await limiter.allow()).toBe(true)

    const key = randomUUID()
    expect(await hitRateLimit(key, 1, 1)).toBe(true)
    expect(await hitRateLimit(key, 1, 1)).toBe(false)
    await new Promise((r) => setTimeout(r, 1100))
    expect(await hitRateLimit(key, 1, 1)).toBe(true)
  })
})

describe.skipIf(!url)('lease lifecycle (database)', () => {
  const today = leaseToday()
  const day = (offset: number) => plusDays(today, offset).toISOString().slice(0, 10)
  let me: Awaited<ReturnType<typeof account>>

  beforeEach(async () => {
    me = await account()
    state.userId = me.userId
  })

  const houseStatus = async () =>
    (await prisma.house.findUniqueOrThrow({ where: { id: me.houseId } })).status
  const states = async () =>
    Object.fromEntries((await getContractsIndex(me.userId)).rows.map((r) => [r.id, r.state]))

  it('does not count a renewal signed early until it starts', async () => {
    const current = await sign(me.houseId, me.tenantId, day(-330))
    const before = await getDesktopKpis(me.userId)
    expect(before[0].value).toBe('$5,000')
    expect((await getAttentionItems(me.userId)).map((i) => i.kind)).toEqual(['expiring'])

    const row = await prisma.contract.findUniqueOrThrow({ where: { id: current } })
    const next = await sign(me.houseId, me.tenantId, renewalStart(row).toISOString().slice(0, 10))
    const after = await getDesktopKpis(me.userId)
    expect(after[0].value).toBe('$5,000')
    expect(after[2].value).toBe('1')
    expect(await getAttentionItems(me.userId)).toEqual([])
    expect(await states()).toEqual({ [current]: 'vigente', [next]: 'proximo' })
    const [mobile] = await getMobileHouses(me.userId)
    expect(mobile).toMatchObject({ contractId: current, contractState: 'vigente', isPorVencer: false })

    // Cancelling the renewal leaves the current lease alone.
    await cancelContract(next)
    expect(await states()).toEqual({ [current]: 'vigente', [next]: 'terminado' })
    expect(await houseStatus()).toBe('RENTED')
  })

  it('frees the property when the tenant leaves after a renewal, and can undo it', async () => {
    const first = await sign(me.houseId, me.tenantId, day(-800))
    const row = await prisma.contract.findUniqueOrThrow({ where: { id: first } })
    const second = await sign(me.houseId, me.tenantId, renewalStart(row).toISOString().slice(0, 10))
    expect(await states()).toEqual({ [first]: 'terminado', [second]: 'sinRenovar' })
    expect(await houseStatus()).toBe('RENTED')

    expect(await cancelContract(second)).toMatchObject({ ok: true })
    expect(await houseStatus()).toBe('AVAILABLE')
    expect(await getAttentionItems(me.userId)).toEqual([])
    expect((await getMobileHouses(me.userId))[0].houseStatus).toBe('AVAILABLE')

    await undoTermination(second)
    expect(await houseStatus()).toBe('RENTED')
    expect((await states())[second]).toBe('sinRenovar')
  })

  it('keeps a cancelled lease as history and frees the property', async () => {
    const id = await sign(me.houseId, me.tenantId, day(-30))
    await cancelContract(id)
    expect(await states()).toEqual({ [id]: 'terminado' })
    expect(await houseStatus()).toBe('AVAILABLE')
  })

  it('rejects overlapping leases, even when saved at the same moment', async () => {
    const saves = await Promise.all([1, 2, 3].map(() => createContract(lease(me.houseId, me.tenantId, day(0)))))
    expect(saves.filter((r) => r.ok)).toHaveLength(1)
    expect(saves.find((r) => !r.ok)).toMatchObject({ error: expect.stringContaining('se cruzan') })
    expect(await prisma.contract.count({ where: { houseId: me.houseId, status: 'ACTIVE' } })).toBe(1)
  })

  it('keeps the printed end date of older leases unless their term changes', async () => {
    const id = await sign(me.houseId, me.tenantId, '2030-01-01')
    await prisma.contract.update({ where: { id }, data: { expirationDate: new Date('2031-01-01') } })
    const end = async () =>
      (await prisma.contract.findUniqueOrThrow({ where: { id } })).expirationDate

    await updateContract(id, lease(me.houseId, me.tenantId, '2030-01-01'))
    expect(await end()).toEqual(new Date('2031-01-01'))
    await updateContract(id, lease(me.houseId, me.tenantId, '2030-01-01', '6'))
    expect(await end()).toEqual(leaseEnd(new Date('2030-01-01'), 6))
  })

  it('returns a message for invalid values', async () => {
    expect(await createContract(lease(me.houseId, me.tenantId, 'x'))).toMatchObject({ ok: false })
    expect(await createContract(lease(me.houseId, me.tenantId, day(0), '0'))).toMatchObject({ ok: false })
  })
})

describe.skipIf(!url)('drafts, signing and stored PDFs (database)', () => {
  const day = (offset: number) => plusDays(leaseToday(), offset).toISOString().slice(0, 10)
  let me: Awaited<ReturnType<typeof account>>

  beforeEach(async () => {
    me = await account()
    state.userId = me.userId
  })

  async function draft(start = day(-10)) {
    const result = await createDraft(lease(me.houseId, me.tenantId, start))
    if (!result.ok) throw new Error(result.error)
    return result.id
  }
  const get = (id: string) => prisma.contract.findUniqueOrThrow({ where: { id } })
  const houseStatus = async () =>
    (await prisma.house.findUniqueOrThrow({ where: { id: me.houseId } })).status
  const docs = (contractId: string) =>
    prisma.contractDocument.findMany({ where: { contractId }, orderBy: { createdAt: 'asc' } })

  it('counts a draft for nothing until it is signed', async () => {
    const id = await draft()
    expect(await houseStatus()).toBe('AVAILABLE')
    expect((await getMobileHouses(me.userId))[0].houseStatus).toBe('RESERVED')
    expect((await getAttentionItems(me.userId)).map((i) => i.kind)).toEqual(['draft'])
    expect((await getDesktopKpis(me.userId))[0].value).toBe('$0')
    expect(await docs(id)).toHaveLength(0)

    expect(await signContract(id, day(1))).toMatchObject({ ok: false })
    expect(await signContract(id, day(-12))).toEqual({ ok: true, id })
    expect((await get(id)).signingDate).toEqual(new Date(day(-12)))
    expect(await houseStatus()).toBe('RENTED')
    const [doc] = await docs(id)
    expect(Buffer.from(doc.pdf).subarray(0, 5).toString()).toBe('%PDF-')
    expect(await signContract(id, day(0))).toMatchObject({ ok: false })
  })

  it('allows several drafts but signs only one for the same days', async () => {
    const [a, b] = [await draft(), await draft()]
    const results = await Promise.all([signContract(a, day(0)), signContract(b, day(0))])
    expect(results.filter((r) => r.ok)).toHaveLength(1)
    const loser = results[0].ok ? b : a
    expect((await get(loser)).status).toBe('DRAFT')
    expect(await docs(loser)).toHaveLength(0)
    expect(await deleteDraft(loser)).toMatchObject({ ok: true })
  })

  it('deletes only the chosen drafts that clash, when signing', async () => {
    const [a, b] = [await draft(), await draft()]
    const later = await draft('2031-01-01')
    expect(await signContract(a, day(0), [b, later, 'not-a-lease'])).toEqual({ ok: true, id: a, discarded: 1 })
    expect(await prisma.contract.findUnique({ where: { id: b } })).toBeNull()
    expect((await get(later)).status).toBe('DRAFT')
  })

  it('locks signed leases; reopening keeps the earlier PDF and the reason', async () => {
    const id = await draft()
    await signContract(id, day(0))
    const changed = lease(me.houseId, me.tenantId, day(-10))
    changed.set('rentPrice', '6000.50')
    expect(await saveLeaseTerms(id, changed)).toMatchObject({ ok: false })
    expect(await deleteDraft(id)).toMatchObject({ ok: false })

    expect(await reopenContract(id, ' ')).toMatchObject({ ok: false })
    expect(await reopenContract(id, 'Renta mal escrita')).toMatchObject({ ok: true })
    expect(await houseStatus()).toBe('RENTED')
    expect(await deleteDraft(id)).toMatchObject({ ok: false })
    expect(await saveLeaseTerms(id, changed)).toMatchObject({ ok: true })
    expect(await signContract(id, day(0))).toMatchObject({ ok: true })

    const [before, after] = await docs(id)
    expect(before).toMatchObject({ reopenReason: 'Renta mal escrita', reconstructed: false })
    expect(after.reopenedAt).toBeNull()
    expect(Buffer.compare(Buffer.from(before.pdf), Buffer.from(after.pdf))).not.toBe(0)
    expect((await get(id)).reopenedAt).toBeNull()
  })

  it('keeps a rebuilt PDF when correcting a lease from before PDFs were stored', async () => {
    const id = await sign(me.houseId, me.tenantId, day(-10))
    await prisma.contractDocument.deleteMany({ where: { contractId: id } })
    expect(await updateContract(id, lease(me.houseId, me.tenantId, day(-10)))).toMatchObject({ ok: true })
    expect((await docs(id)).map((x) => x.reconstructed)).toEqual([true, false])
  })

  it('plans a move-out, rejects invalid ones and guards the undo', async () => {
    const id = await sign(me.houseId, me.tenantId, day(-30))
    expect(await terminateContract(id, day(-31), 'x')).toMatchObject({ ok: false })
    expect(await terminateContract(id, day(5), '')).toMatchObject({ ok: false })
    expect(await terminateContract(id, day(5), 'Se muda')).toMatchObject({ ok: true })
    expect(await houseStatus()).toBe('RENTED')

    // The next tenant can sign from the move-out day, and then the undo is refused.
    expect(await createContract(lease(me.houseId, me.tenantId, day(4)))).toMatchObject({ ok: false })
    const next = await sign(me.houseId, me.tenantId, day(5))
    expect(await undoTermination(id)).toMatchObject({ ok: false })
    expect((await get(id)).terminatedOn).toEqual(new Date(day(5)))
    await terminateContract(next, day(0), 'No se concretó')
    expect(await undoTermination(id)).toMatchObject({ ok: true })
  })

  it("does not touch another account's leases", async () => {
    const id = await draft()
    state.userId = (await account()).userId
    for (const result of [
      await signContract(id, day(0)),
      await deleteDraft(id),
      await reopenContract(id, 'x'),
      await terminateContract(id, day(0), 'x'),
    ])
      expect(result).toEqual({ ok: false, error: 'Contrato no encontrado' })
    expect((await get(id)).status).toBe('DRAFT')
  })
})
