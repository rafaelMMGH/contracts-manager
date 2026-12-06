'use server'

import type { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { storeDocument } from '@/lib/contractDocument'
import { leaseSelect, syncHouseStatusFromContracts } from '@/lib/houseContract'
import { leaseEnd, leasesOverlap, leaseToday, resolveLeases } from '@/lib/leaseRules'
import { assertOwned } from '@/lib/ownership'
import { requireUserId } from '@/lib/requireUserId'

/** `error` is ready to show. Expected problems are returned: thrown messages are hidden in production. */
export type SaveContractResult = { ok: true; id: string } | { ok: false; error: string }

function revalidateContractPaths(houseId: string) {
  revalidatePath('/')
  revalidatePath('/contracts')
  revalidatePath('/houses')
  revalidatePath(`/houses/${houseId}`)
}

/** A YYYY-MM-DD form value, or null. Rejects days that don't exist (Feb 31). */
function parseDay(value: string): Date | null {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : NaN)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? date : null
}

function parseLease(formData: FormData) {
  const text = (name: string) => String(formData.get(name) ?? '').trim()
  const startDate = parseDay(text('startDate'))
  const deadline = Number(text('deadline'))
  const startDateDay = Number(text('startDateDay'))
  const rentPrice = parseFloat(text('rentPrice'))
  const depositPrice = parseFloat(text('depositPrice'))

  if (!startDate) return { error: 'Revisa la fecha de inicio' }
  if (!Number.isInteger(deadline) || deadline < 1 || deadline > 120) return { error: 'Revisa el plazo' }
  if (!Number.isInteger(startDateDay) || startDateDay < 1 || startDateDay > 31)
    return { error: 'El día de pago debe estar entre 1 y 31' }
  if (!(rentPrice > 0)) return { error: 'La renta debe ser mayor a cero' }
  if (!(depositPrice >= 0)) return { error: 'Revisa el depósito' }

  return {
    data: {
      houseId: text('houseId'),
      tenantId: text('tenantId'),
      rentPrice,
      depositPrice,
      startDate,
      startDateDay,
      deadline,
      witnessName: text('witnessName'),
      witness2Name: text('witness2Name'),
    },
  }
}

const shortDate = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

/** An expected problem, with a message ready to show. Rolls the transaction back. */
class LeaseError extends Error {}

type Tx = Prisma.TransactionClient

/**
 * Runs a lease change as one transaction: it is saved completely or not at all.
 * The timeout leaves room to build the PDF.
 */
async function change(
  run: (tx: Tx) => Promise<{ id: string; houseIds: string[] }>
): Promise<SaveContractResult> {
  try {
    const { id, houseIds } = await prisma.$transaction(run, { maxWait: 10_000, timeout: 30_000 })
    houseIds.forEach(revalidateContractPaths)
    return { ok: true, id }
  } catch (err) {
    if (err instanceof LeaseError) return { ok: false, error: err.message }
    throw err
  }
}

const lockedSelect = {
  ...leaseSelect,
  houseId: true,
  reopenedAt: true,
  signingDate: true,
} as const

/**
 * Loads a lease for changing it. Locks its property (and `alsoHouseId`) first,
 * always in the same order, so changes on a property run one at a time.
 */
async function lockLease(tx: Tx, id: string, userId: string, alsoHouseId?: string) {
  const found = await tx.contract.findFirst({ where: { id, userId }, select: { houseId: true } })
  if (!found) throw new LeaseError('Contrato no encontrado')
  for (const h of Array.from(new Set([found.houseId, alsoHouseId ?? found.houseId])).sort())
    await lockHouse(tx, h)
  return tx.contract.findFirstOrThrow({ where: { id, userId }, select: lockedSelect })
}

async function lockHouse(tx: Tx, houseId: string) {
  await tx.$queryRaw`SELECT "id" FROM "House" WHERE "id" = ${houseId} FOR UPDATE`
}

/** Signed leases on a property can't share days. Drafts can. */
async function assertNoOverlap(tx: Tx, id: string) {
  const lease = await tx.contract.findUniqueOrThrow({
    where: { id },
    select: { ...leaseSelect, houseId: true },
  })
  const others = await tx.contract.findMany({
    where: { houseId: lease.houseId, status: { not: 'DRAFT' }, id: { not: id } },
    select: { ...leaseSelect, tenant: { select: { fullName: true } } },
  })
  const clash = others.find((o) => leasesOverlap(lease, o))
  if (clash)
    throw new LeaseError(
      `Las fechas se cruzan con el contrato de ${clash.tenant.fullName} (${shortDate.format(clash.startDate)} a ${shortDate.format(clash.expirationDate)})`
    )
}

/** Saves the property status after a lease started to count again. */
async function occupyHouse(tx: Tx, houseId: string, leaseId: string, userId: string) {
  // Older leases added for the record don't change who lives there now.
  const all = await tx.contract.findMany({ where: { houseId }, select: leaseSelect })
  if (resolveLeases(all, true).current?.id === leaseId)
    await tx.house.updateMany({ where: { id: houseId, userId }, data: { status: 'RENTED' } })
  else await syncHouseStatusFromContracts(houseId, userId, tx)
}

/* ── Steps shared by the actions below (inside a transaction) ─────────────── */

type LeaseData = NonNullable<ReturnType<typeof parseLease>['data']>

async function insertDraft(tx: Tx, userId: string, data: LeaseData) {
  // Before inserting: the insert itself half-locks the property, and two saves would deadlock.
  await lockHouse(tx, data.houseId)
  return tx.contract.create({
    data: {
      ...data,
      userId,
      expirationDate: leaseEnd(data.startDate, data.deadline),
      status: 'DRAFT',
    },
    select: { id: true },
  })
}

/** Changes the terms of a draft or a reopened lease; signed ones are locked. */
async function saveTerms(tx: Tx, userId: string, id: string, data: LeaseData) {
  const lease = await lockLease(tx, id, userId, data.houseId)
  if (lease.status !== 'DRAFT' && !lease.reopenedAt)
    throw new LeaseError('El contrato ya está firmado. Reábrelo para corregirlo.')

  // An unchanged term keeps its end date: older leases have it printed on paper.
  const sameTerm =
    lease.startDate.getTime() === data.startDate.getTime() && lease.deadline === data.deadline
  await tx.contract.update({
    where: { id },
    data: {
      ...data,
      expirationDate: sameTerm ? lease.expirationDate : leaseEnd(data.startDate, data.deadline),
    },
  })

  if (lease.status !== 'DRAFT') {
    // A reopened lease still counts, so the same rules apply as when signing.
    const moved = lease.houseId !== data.houseId
    if (moved || !sameTerm) await assertNoOverlap(tx, id)
    await occupyHouse(tx, data.houseId, id, userId)
    if (moved) await syncHouseStatusFromContracts(lease.houseId, userId, tx)
  }
  return [lease.houseId, data.houseId]
}

/** Locks the terms and stores the PDF: first signing, or again after a correction. */
async function sign(tx: Tx, userId: string, id: string, signingDate: Date) {
  const lease = await lockLease(tx, id, userId)
  if (lease.status !== 'DRAFT' && !lease.reopenedAt)
    throw new LeaseError('El contrato ya está firmado')
  if (lease.status === 'DRAFT') await assertNoOverlap(tx, id)

  await tx.contract.update({
    where: { id },
    data: { signingDate, reopenedAt: null, ...(lease.status === 'DRAFT' ? { status: 'ACTIVE' } : {}) },
  })
  await storeDocument(tx, id)
  await occupyHouse(tx, lease.houseId, id, userId)
  return lease.houseId
}

/** Unlocks a signed lease. The PDF it had stays, with the reason it was replaced. */
async function reopen(tx: Tx, userId: string, id: string, reason: string) {
  const lease = await lockLease(tx, id, userId)
  if (lease.status === 'DRAFT') throw new LeaseError('El contrato aún no está firmado')
  if (lease.reopenedAt) throw new LeaseError('El contrato ya está abierto para corregirlo')

  const now = new Date()
  const current =
    (await tx.contractDocument.findFirst({
      where: { contractId: id },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    })) ?? (await storeDocument(tx, id, true))
  await tx.contractDocument.update({
    where: { id: current.id },
    data: { reopenedAt: now, reopenReason: reason },
  })
  await tx.contract.update({ where: { id }, data: { reopenedAt: now } })
  return lease
}

/* ── Actions ──────────────────────────────────────────────────────────────── */

async function readLease(formData: FormData) {
  const userId = await requireUserId()
  const parsed = parseLease(formData)
  if (parsed.data)
    await assertOwned(userId, { houseId: parsed.data.houseId, tenantId: parsed.data.tenantId })
  return { userId, ...parsed }
}

/** Creates an unsigned lease. A property can have several. */
export async function createDraft(formData: FormData): Promise<SaveContractResult> {
  const { userId, data, error } = await readLease(formData)
  if (!data) return { ok: false, error }
  return change(async (tx) => ({
    id: (await insertDraft(tx, userId, data)).id,
    houseIds: [data.houseId],
  }))
}

/** Saves changes to a draft or a reopened lease. */
export async function saveLeaseTerms(id: string, formData: FormData): Promise<SaveContractResult> {
  const { userId, data, error } = await readLease(formData)
  if (!data) return { ok: false, error }
  return change(async (tx) => ({ id, houseIds: await saveTerms(tx, userId, id, data) }))
}

/** Marcar como firmado. `signedOn` is the date on the paper (YYYY-MM-DD). */
export async function signContract(id: string, signedOn: string): Promise<SaveContractResult> {
  const userId = await requireUserId()
  const date = parseDay(signedOn)
  if (!date) return { ok: false, error: 'Revisa la fecha de firma' }
  if (date > leaseToday()) return { ok: false, error: 'La fecha de firma no puede ser futura' }
  return change(async (tx) => ({ id, houseIds: [await sign(tx, userId, id, date)] }))
}

export async function reopenContract(id: string, reason: string): Promise<SaveContractResult> {
  const userId = await requireUserId()
  if (!reason.trim()) return { ok: false, error: 'Escribe el motivo de la corrección' }
  return change(async (tx) => ({
    id,
    houseIds: [(await reopen(tx, userId, id, reason.trim())).houseId],
  }))
}

/**
 * Terminar contrato: kept as history. `moveOut` (YYYY-MM-DD) is the day the
 * property is free and can be planned ahead. A lease that hasn't started is
 * called off instead, whatever the date.
 */
export async function terminateContract(
  id: string,
  moveOut: string,
  reason: string
): Promise<SaveContractResult> {
  const userId = await requireUserId()
  const date = parseDay(moveOut)
  if (!date) return { ok: false, error: 'Revisa la fecha de salida' }
  if (!reason.trim()) return { ok: false, error: 'Escribe el motivo' }

  return change(async (tx) => {
    const today = leaseToday()
    const lease = await lockLease(tx, id, userId)
    if (lease.status === 'DRAFT') throw new LeaseError('Un borrador se elimina, no se termina')
    if (lease.terminatedOn && lease.terminatedOn <= today)
      throw new LeaseError('El contrato ya está terminado')
    const started = lease.startDate <= today
    if (started && date < lease.startDate)
      throw new LeaseError('La salida no puede ser antes del inicio del contrato')

    await tx.contract.update({
      where: { id },
      data: { terminatedOn: started ? date : today, terminationReason: reason.trim() },
    })
    await syncHouseStatusFromContracts(lease.houseId, userId, tx)
    return { id, houseIds: [lease.houseId] }
  })
}

/** Undoes a move-out, unless someone else has leased those days since. */
export async function undoTermination(id: string): Promise<SaveContractResult> {
  const userId = await requireUserId()
  return change(async (tx) => {
    const lease = await lockLease(tx, id, userId)
    if (!lease.terminatedOn) throw new LeaseError('El contrato no está terminado')
    await tx.contract.update({
      where: { id },
      // Leases cancelled by older versions go back to a plain signed lease.
      data: { terminatedOn: null, terminationReason: null, status: 'ACTIVE' },
    })
    await assertNoOverlap(tx, id)
    await occupyHouse(tx, lease.houseId, id, userId)
    return { id, houseIds: [lease.houseId] }
  })
}

/** Only leases that were never signed can be deleted. */
export async function deleteDraft(id: string): Promise<SaveContractResult> {
  const userId = await requireUserId()
  return change(async (tx) => {
    const lease = await lockLease(tx, id, userId)
    if (lease.status !== 'DRAFT') throw new LeaseError('Un contrato firmado no se puede eliminar')
    await tx.contract.delete({ where: { id } })
    return { id, houseIds: [lease.houseId] }
  })
}

/* ── For the current screens, until they get drafts and signing (step 4) ──── */

/** Creates a lease and signs it today. */
export async function createContract(formData: FormData): Promise<SaveContractResult> {
  const { userId, data, error } = await readLease(formData)
  if (!data) return { ok: false, error }
  return change(async (tx) => {
    const { id } = await insertDraft(tx, userId, data)
    await sign(tx, userId, id, leaseToday())
    return { id, houseIds: [data.houseId] }
  })
}

/** Saves changes; a signed lease is reopened and signed again in one go. */
export async function updateContract(id: string, formData: FormData): Promise<SaveContractResult> {
  const { userId, data, error } = await readLease(formData)
  if (!data) return { ok: false, error }
  return change(async (tx) => {
    const lease = await lockLease(tx, id, userId, data.houseId)
    const signed = lease.status !== 'DRAFT'
    if (signed && !lease.reopenedAt) await reopen(tx, userId, id, 'Edición del contrato')
    const houseIds = await saveTerms(tx, userId, id, data)
    if (signed) await sign(tx, userId, id, lease.signingDate)
    return { id, houseIds }
  })
}

export async function cancelContract(id: string): Promise<SaveContractResult> {
  return terminateContract(id, leaseToday().toISOString().slice(0, 10), 'Contrato cancelado')
}
