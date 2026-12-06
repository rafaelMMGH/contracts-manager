'use server'

import type { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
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

function parseLease(formData: FormData) {
  const text = (name: string) => String(formData.get(name) ?? '').trim()
  const startDate = new Date(/^\d{4}-\d{2}-\d{2}$/.test(text('startDate')) ? text('startDate') : NaN)
  const deadline = Number(text('deadline'))
  const startDateDay = Number(text('startDateDay'))
  const rentPrice = parseFloat(text('rentPrice'))
  const depositPrice = parseFloat(text('depositPrice'))

  if (Number.isNaN(startDate.getTime())) return { error: 'Revisa la fecha de inicio' }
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

/** Serializes lease changes on a property, so two saves can't both pass the overlap check. */
async function lockHouse(tx: Prisma.TransactionClient, houseId: string) {
  await tx.$queryRaw`SELECT "id" FROM "House" WHERE "id" = ${houseId} FOR UPDATE`
}

async function overlapError(
  tx: Prisma.TransactionClient,
  lease: { houseId: string; startDate: Date; expirationDate: Date; deadline: number },
  exceptId?: string
): Promise<string | null> {
  const others = await tx.contract.findMany({
    where: { houseId: lease.houseId, status: { not: 'CANCELLED' }, id: { not: exceptId } },
    select: { ...leaseSelect, tenant: { select: { fullName: true } } },
  })
  const clash = others.find((o) => leasesOverlap(lease, o))
  return clash
    ? `Las fechas se cruzan con el contrato de ${clash.tenant.fullName} (${shortDate.format(clash.startDate)} a ${shortDate.format(clash.expirationDate)})`
    : null
}

export async function createContract(formData: FormData): Promise<SaveContractResult> {
  const userId = await requireUserId()
  const parsed = parseLease(formData)
  if (!parsed.data) return { ok: false, error: parsed.error }
  const { houseId, tenantId, startDate, deadline } = parsed.data
  await assertOwned(userId, { houseId, tenantId })
  const lease = { ...parsed.data, expirationDate: leaseEnd(startDate, deadline) }

  const result = await prisma.$transaction(async (tx): Promise<SaveContractResult> => {
    await lockHouse(tx, houseId)
    const error = await overlapError(tx, lease)
    if (error) return { ok: false, error }

    const { id } = await tx.contract.create({
      data: { ...lease, userId, signingDate: leaseToday(), status: 'ACTIVE' },
    })
    // Older leases added for the record don't change who lives there now.
    const all = await tx.contract.findMany({ where: { houseId }, select: leaseSelect })
    if (resolveLeases(all, true).current?.id === id)
      await tx.house.updateMany({ where: { id: houseId, userId }, data: { status: 'RENTED' } })
    else await syncHouseStatusFromContracts(houseId, userId, tx)
    return { ok: true, id }
  })

  if (result.ok) revalidateContractPaths(houseId)
  return result
}

export async function updateContract(id: string, formData: FormData): Promise<SaveContractResult> {
  const userId = await requireUserId()
  const parsed = parseLease(formData)
  if (!parsed.data) return { ok: false, error: parsed.error }
  const { houseId, tenantId, startDate, deadline } = parsed.data
  await assertOwned(userId, { houseId, tenantId })

  const existing = await prisma.contract.findFirst({
    where: { id, userId },
    select: { ...leaseSelect, houseId: true },
  })
  if (!existing) throw new Error('Contrato no encontrado')

  const sameTerm =
    existing.startDate.getTime() === startDate.getTime() && existing.deadline === deadline
  const moved = existing.houseId !== houseId
  // An unchanged term keeps its end date: older leases have it printed on paper.
  const lease = {
    ...parsed.data,
    expirationDate: sameTerm ? existing.expirationDate : leaseEnd(startDate, deadline),
  }

  const result = await prisma.$transaction(async (tx): Promise<SaveContractResult> => {
    // Same order every time, so two edits can't wait on each other.
    for (const h of Array.from(new Set([existing.houseId, houseId])).sort()) await lockHouse(tx, h)
    const error = sameTerm && !moved ? null : await overlapError(tx, lease, id)
    if (error) return { ok: false, error }

    await tx.contract.updateMany({ where: { id, userId }, data: lease })
    if (moved) {
      await tx.house.updateMany({ where: { id: houseId, userId }, data: { status: 'RENTED' } })
      await syncHouseStatusFromContracts(existing.houseId, userId, tx)
    }
    await syncHouseStatusFromContracts(houseId, userId, tx)
    return { ok: true, id }
  })

  if (result.ok) {
    revalidateContractPaths(houseId)
    if (moved) revalidateContractPaths(existing.houseId)
  }
  return result
}

/**
 * Cancelar contrato: a lease that already started stays as history; one that
 * never started is removed, so CANCELLED always means "the tenant left".
 */
export async function cancelContract(id: string) {
  const userId = await requireUserId()
  const lease = await prisma.contract.findFirst({
    where: { id, userId },
    select: { houseId: true, startDate: true },
  })
  if (!lease) throw new Error('Contrato no encontrado')

  await prisma.$transaction(async (tx) => {
    await lockHouse(tx, lease.houseId)
    if (lease.startDate > leaseToday()) await tx.contract.deleteMany({ where: { id, userId } })
    else await tx.contract.updateMany({ where: { id, userId }, data: { status: 'CANCELLED' } })
    await syncHouseStatusFromContracts(lease.houseId, userId, tx)
  })
  revalidateContractPaths(lease.houseId)
}
