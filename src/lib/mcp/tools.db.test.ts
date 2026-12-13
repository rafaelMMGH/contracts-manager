/**
 * Calls the tools through the MCP protocol, as a client would. The database
 * tests need a disposable database, like src/lib/actions.db.test.ts:
 *   TEST_DATABASE_URL=postgresql://localhost:5432/some_scratch_db npm test
 */
import { randomUUID } from 'crypto'
import { createMcpHandler } from 'mcp-handler'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Hoisted above the imports, so Prisma can never open the development database.
const url = vi.hoisted(() => {
  const test = process.env.TEST_DATABASE_URL
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED = test || 'postgresql://disabled.invalid/none'
  return test
})

const state = vi.hoisted(() => ({ userId: '' }))
vi.mock('@/lib/mcp/currentUser', () => ({ getCurrentUserId: async () => state.userId }))

import { POST } from '@/app/api/mcp/route'
import { leaseToday, plusDays } from '@/lib/leaseRules'
import { registerTools } from '@/lib/mcp/tools'
import { prisma } from '@/lib/prisma'

const handler = createMcpHandler(registerTools)

function request(method: string, params: object = {}) {
  return new Request('http://localhost/api/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-06-18',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
}

async function send(method: string, params?: object) {
  const body = await (await handler(request(method, params))).text()
  const data = body.split('\n').find((line) => line.startsWith('data:'))
  return JSON.parse(data ? data.slice(5) : body).result
}

async function call(name: string, args: object = {}) {
  const result = await send('tools/call', { name, arguments: args })
  return { text: result.content[0].text as string, isError: Boolean(result.isError) }
}

const TOOLS = [
  'get_portfolio_summary',
  'list_attention_items',
  'list_contracts',
  'list_properties',
  'get_property',
  'find_contact',
]

describe('MCP server', () => {
  it('is closed outside development', async () => {
    expect((await POST(request('tools/list'))).status).toBe(404)
  })

  it('offers only read-only tools, and none accepts a user id', async () => {
    const { tools } = await send('tools/list')
    expect(tools.map((t: { name: string }) => t.name)).toEqual(TOOLS)
    for (const tool of tools) {
      expect(tool.annotations.readOnlyHint).toBe(true)
      expect(Object.keys(tool.inputSchema.properties ?? {}).join()).not.toMatch(/user/i)
    }
  })

  it('rejects invalid inputs', async () => {
    expect((await call('list_contracts', { state: 'otro' })).isError).toBe(true)
    expect((await call('list_contracts', { offset: -1 })).isError).toBe(true)
    expect((await call('list_contracts', { expiresWithinDays: 1.5 })).isError).toBe(true)
    expect((await call('find_contact', { search: ' ' })).isError).toBe(true)
  })
})

describe.skipIf(!url)('MCP tools (database)', () => {
  const day = (offset: number) => plusDays(leaseToday(), offset)

  /** One account whose private values all carry `tag`, so a leak is easy to spot. */
  async function account(tag: string) {
    const { id: userId } = await prisma.user.create({
      data: { email: `${randomUUID()}@test.mx`, password: 'x', mcpAccess: { create: { enabled: true } } },
    })
    const owner = await prisma.owner.create({
      data: { userId, name: `Dueña ${tag}`, phone: `OWNERPHONE-${tag}`, email: `o@${tag}.mx`, address: `SECRET-${tag}` },
    })
    const house = await prisma.house.create({
      data: {
        userId, ownerId: owner.id, name: `Casa ${tag}`, street: 'Calle', number: '1', colony: 'Centro',
        city: 'Tuxtla', state: 'Chiapas', zipCode: '29000', notes: `SECRET-${tag}`, status: 'RENTED',
      },
    })
    const tenant = await prisma.tenant.create({
      data: {
        userId, fullName: `José Pérez ${tag}`, phone: `PHONE-${tag}`, email: `t@${tag}.mx`,
        curpRfc: `SECRET-${tag}`, currentAddress: `SECRET-${tag}`, employerName: `SECRET-${tag}`,
        emergencyContactName: `SECRET-${tag}`, referenceName: `SECRET-${tag}`, monthlyIncome: 98765,
      },
    })
    const contract = await lease({ userId, houseId: house.id, tenantId: tenant.id }, -100, 20, tag)
    return { userId, ownerId: owner.id, houseId: house.id, tenantId: tenant.id, contractId: contract.id }
  }

  const lease = (
    ids: { userId: string; houseId: string; tenantId: string },
    start: number, end: number, tag: string, status: 'ACTIVE' | 'DRAFT' = 'ACTIVE'
  ) =>
    prisma.contract.create({
      data: {
        userId: ids.userId, houseId: ids.houseId, tenantId: ids.tenantId, status,
        rentPrice: 5000.5, depositPrice: 7000, startDate: day(start), expirationDate: day(end), startDateDay: 5,
        deadline: 4, witnessName: `SECRET-${tag}`, witness2Name: `SECRET-${tag}`,
      },
    })

  let me: Awaited<ReturnType<typeof account>>
  let other: Awaited<ReturnType<typeof account>>

  beforeEach(async () => {
    ;[me, other] = await Promise.all([account('MIO'), account('AJENO')])
    state.userId = me.userId
  })

  it("never shows another account's data, even when given its IDs", async () => {
    const answers = await Promise.all([
      call('get_portfolio_summary'),
      call('list_attention_items'),
      call('list_contracts'),
      call('list_contracts', { search: 'AJENO' }),
      call('list_properties'),
      call('list_properties', { search: 'AJENO' }),
      call('get_property', { id: other.houseId }),
      call('find_contact', { search: 'José' }),
      call('find_contact', { search: 'AJENO' }),
      call('find_contact', { search: other.tenantId }),
      call('find_contact', { search: other.ownerId }),
    ])
    for (const { text } of answers) {
      expect(text).not.toContain('AJENO')
      for (const id of Object.values(other)) expect(text).not.toContain(id)
    }
    expect(answers[0].text).toContain('1 rentado de 1 inmueble')
    expect(answers[6].isError).toBe(true)
  })

  it('rejects users without access in every tool', async () => {
    // Valid inputs, so the answer is about access and not about validation.
    const args: Record<string, object> = {
      get_property: { id: me.houseId },
      find_contact: { search: 'José' },
    }
    const expectRejected = async () => {
      for (const name of TOOLS) {
        const answer = await call(name, args[name])
        expect(answer.isError, name).toBe(true)
        expect(answer.text, name).toContain('no tiene acceso')
      }
    }

    const where = { userId: me.userId }
    await prisma.mcpAccess.update({ where, data: { enabled: false } })
    await expectRejected()

    await prisma.mcpAccess.delete({ where })
    await expectRejected()
  })

  it('allows 60 calls a minute per user, whatever the tool', async () => {
    // At the same moment, as a model running tools in parallel would.
    const calls = await Promise.all(Array.from({ length: 60 }, () => call('list_properties')))
    expect(calls.filter((answer) => answer.isError)).toEqual([])

    const extra = await call('list_contracts')
    expect(extra.isError).toBe(true)
    expect(extra.text).toContain('Demasiadas consultas')

    state.userId = other.userId
    expect((await call('list_contracts')).isError).toBe(false)
  })

  it('logs every tool once, and whether it worked', async () => {
    const where = { userId: me.userId }
    const logged = async () =>
      (await prisma.mcpCall.findMany({ where, orderBy: { createdAt: 'asc' } })).map((row) => [row.tool, row.ok])

    const args: Record<string, object> = {
      get_property: { id: me.houseId },
      find_contact: { search: 'José' },
    }
    for (const name of TOOLS) await call(name, args[name])
    expect(await logged()).toEqual(TOOLS.map((name) => [name, true]))

    // Answers with an error instead of throwing it.
    await call('get_property', { id: other.houseId })
    expect((await logged()).at(-1)).toEqual(['get_property', false])

    await prisma.mcpAccess.update({ where, data: { enabled: false } })
    await call('list_contracts')
    expect(await logged()).toHaveLength(TOOLS.length + 1)
  })

  it('keeps internal errors on the server', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const query = vi.spyOn(prisma.house, 'findMany').mockRejectedValueOnce(new Error('INTERNAL query'))
    const access = vi.spyOn(prisma.mcpAccess, 'findUnique')
    const failed = { isError: true, text: 'No se pudo completar la consulta. Intenta de nuevo.' }
    try {
      expect(await call('list_properties')).toEqual(failed)
      access.mockRejectedValueOnce(new Error('INTERNAL access'))
      expect(await call('list_properties')).toEqual(failed)
      expect(log.mock.calls.map(([, error]) => String(error))).toEqual(['Error: INTERNAL query', 'Error: INTERNAL access'])
    } finally {
      for (const spy of [log, query, access]) spy.mockRestore()
    }
  })

  it('deletes log rows after 90 days', async () => {
    const row = (tool: string, days: number) => ({
      userId: me.userId, tool, ok: true, durationMs: 1, createdAt: plusDays(new Date(), -days),
    })
    await prisma.mcpCall.createMany({ data: [row('old', 91), row('recent', 89)] })
    await call('list_contracts')
    const rows = await prisma.mcpCall.findMany({ where: { userId: me.userId }, orderBy: { createdAt: 'asc' } })
    expect(rows.map((r) => r.tool)).toEqual(['recent', 'list_contracts'])
  })

  it('never shows private fields, and contact details only for one person', async () => {
    const lists = await Promise.all([
      call('get_portfolio_summary'),
      call('list_attention_items'),
      call('list_contracts'),
      call('list_properties'),
      call('get_property', { id: me.houseId }),
    ])
    const tenant = await call('find_contact', { search: 'José Pérez' })
    const owner = await call('find_contact', { search: me.ownerId })
    for (const { text } of [...lists, tenant, owner]) expect(text).not.toMatch(/SECRET|98765|98,765/)
    for (const { text } of lists) expect(text).not.toMatch(/PHONE|@/)

    expect(tenant.text).toContain('PHONE-MIO')
    expect(tenant.text).toContain('t@MIO.mx')
    expect(owner.text).toContain('OWNERPHONE-MIO')
  })

  it('asks which person when several match', async () => {
    const twin = await prisma.tenant.create({
      data: { userId: me.userId, fullName: 'Jose Perez Ruiz', phone: 'PHONE-TWIN' },
    })
    const several = await call('find_contact', { search: 'jose perez' })
    expect(several.text).toContain('2 en total')
    expect(several.text).not.toContain('PHONE')
    expect((await call('find_contact', { search: twin.id })).text).toContain('PHONE-TWIN')
    expect((await call('find_contact', { search: 'jose perez', kind: 'owner' })).text).toContain('ninguno coincide')
  })

  it('filters contracts by state, due date and text without accents', async () => {
    const draft = await lease(me, 30, 200, 'MIO', 'DRAFT')
    const ended = await lease(me, -400, -280, 'MIO')
    const count = async (args: object) =>
      Number((await call('list_contracts', args)).text.match(/(\d+) en total/)?.[1] ?? 0)

    expect(await count({})).toBe(3)
    expect(await count({ state: 'borrador' })).toBe(1)
    expect(await count({ state: 'terminado' })).toBe(1)
    expect(await count({ expiresWithinDays: 19 })).toBe(0)
    expect(await count({ expiresWithinDays: 20 })).toBe(1)
    expect(await count({ search: 'PEREZ casa' })).toBe(3)
    expect(await count({ search: 'nadie' })).toBe(0)

    const detail = (await call('get_property', { id: me.houseId })).text
    for (const id of [draft.id, ended.id, me.contractId]) expect(detail).toContain(`/api/contracts/${id}/pdf`)
    expect(detail).toContain('$5,000.5')
  })

  it('shows contract dates as stored, not the day before', async () => {
    await prisma.contract.update({
      where: { id: me.contractId },
      data: { startDate: new Date('2026-01-01'), expirationDate: new Date('2030-12-31') },
    })
    expect((await call('list_contracts')).text).toMatch(/1 ene 2026 a 31 dic 2030/)
  })

  it('pages long lists without repeating or skipping', async () => {
    await prisma.house.createMany({
      data: Array.from({ length: 29 }, () => ({
        userId: me.userId, ownerId: me.ownerId, name: 'Local', street: 'Av', number: '2', colony: 'Centro',
        city: 'Tuxtla', state: 'Chiapas', zipCode: '29000',
      })),
    })
    const ids = (text: string) => Array.from(text.matchAll(/ID: (\w+)/g), (m) => m[1])
    const first = (await call('list_properties')).text
    const second = (await call('list_properties', { offset: 25 })).text
    expect(first).toContain('30 en total')
    expect(first).toContain('usa offset 25')
    expect(second).not.toContain('usa offset')
    expect(new Set([...ids(first), ...ids(second)]).size).toBe(30)
    expect((await call('list_properties', { offset: 99 })).text).toContain('no hay más resultados')
    expect((await call('list_properties', { status: 'AVAILABLE' })).text).toContain('29 en total')
  })
})
