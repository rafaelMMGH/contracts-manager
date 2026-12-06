'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { syncHouseStatusFromContracts } from '@/lib/houseContract'
import { leaseToday } from '@/lib/leaseRules'
import { requireUserId } from '@/lib/requireUserId'

function revalidateHouse(houseId: string) {
  revalidatePath('/')
  revalidatePath('/houses')
  revalidatePath('/contracts')
  revalidatePath(`/houses/${houseId}`)
}

/**
 * Attention queue: a Rentado house with no current lease → Disponible.
 * Returns true when the status changed, so the caller can offer "Deshacer".
 */
export async function markHouseAvailable(houseId: string): Promise<boolean> {
  const userId = await requireUserId()
  const before = await prisma.house.findFirst({
    where: { id: houseId, userId },
    select: { status: true },
  })
  await syncHouseStatusFromContracts(houseId, userId)
  revalidateHouse(houseId)
  return before?.status === 'RENTED'
}

/** Undo for markHouseAvailable: Disponible → Rentado again. */
export async function undoMarkHouseAvailable(houseId: string) {
  const userId = await requireUserId()
  await prisma.house.updateMany({
    where: { id: houseId, userId, status: 'AVAILABLE' },
    data: { status: 'RENTED' },
  })
  revalidateHouse(houseId)
}

/**
 * Attention queue: the tenant left without renewing. The ended lease is closed
 * (Cancelado, kept as history) and the house goes back to Disponible.
 * Returns true when it changed something, so the caller can offer "Deshacer".
 */
export async function moveOutTenant(contractId: string): Promise<boolean> {
  const userId = await requireUserId()
  const contract = await prisma.contract.findFirst({
    where: {
      id: contractId,
      userId,
      status: { not: 'CANCELLED' },
      expirationDate: { lt: leaseToday() },
    },
    select: { houseId: true },
  })
  if (!contract) return false

  await prisma.$transaction(async (tx) => {
    await tx.contract.update({ where: { id: contractId }, data: { status: 'CANCELLED' } })
    await syncHouseStatusFromContracts(contract.houseId, userId, tx)
  })
  revalidateHouse(contract.houseId)
  return true
}

/** Undo for moveOutTenant: reopen the lease and mark the house as Rentado again. */
export async function undoMoveOutTenant(contractId: string) {
  const userId = await requireUserId()
  const contract = await prisma.contract.findFirst({
    where: { id: contractId, userId, status: 'CANCELLED' },
    select: { houseId: true },
  })
  if (!contract) return

  await prisma.$transaction([
    prisma.contract.update({ where: { id: contractId }, data: { status: 'ACTIVE' } }),
    prisma.house.updateMany({ where: { id: contract.houseId, userId }, data: { status: 'RENTED' } }),
  ])
  revalidateHouse(contract.houseId)
}
