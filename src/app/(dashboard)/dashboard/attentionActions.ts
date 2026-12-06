'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { syncHouseStatusFromContracts } from '@/lib/houseContract'
import { requireUserId } from '@/lib/requireUserId'

function revalidateHouse(houseId: string) {
  revalidatePath('/')
  revalidatePath('/houses')
  revalidatePath(`/houses/${houseId}`)
}

/**
 * Attention queue: flip a past-due Activo contract to Vencido.
 * Returns true when it changed something, so the caller can offer "Deshacer".
 */
export async function markContractExpired(contractId: string): Promise<boolean> {
  const userId = await requireUserId()
  const contract = await prisma.contract.findFirst({
    where: { id: contractId, userId, status: 'ACTIVE', expirationDate: { lt: new Date() } },
    select: { houseId: true },
  })
  if (!contract) return false

  await prisma.contract.update({ where: { id: contractId }, data: { status: 'EXPIRED' } })
  revalidateHouse(contract.houseId)
  return true
}

/** Undo for markContractExpired: Vencido → Activo again. */
export async function undoMarkContractExpired(contractId: string) {
  const userId = await requireUserId()
  const contract = await prisma.contract.findFirst({
    where: { id: contractId, userId, status: 'EXPIRED' },
    select: { houseId: true },
  })
  if (!contract) return

  await prisma.contract.update({ where: { id: contractId }, data: { status: 'ACTIVE' } })
  await syncHouseStatusFromContracts(contract.houseId, userId)
  revalidateHouse(contract.houseId)
}

/**
 * Attention queue: a Rentado house with no attached contract → Disponible.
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
 * Attention queue: the tenant left without renewing. The lapsed lease is
 * closed (Cancelado, kept as history) and the house goes back to Disponible.
 * Returns the previous contract status for "Deshacer", or null if nothing changed.
 */
export async function moveOutTenant(
  contractId: string
): Promise<'ACTIVE' | 'EXPIRED' | null> {
  const userId = await requireUserId()
  const contract = await prisma.contract.findFirst({
    where: {
      id: contractId,
      userId,
      status: { in: ['ACTIVE', 'EXPIRED'] },
      expirationDate: { lt: new Date() },
    },
    select: { houseId: true, status: true },
  })
  if (!contract || contract.status === 'CANCELLED') return null

  await prisma.contract.update({ where: { id: contractId }, data: { status: 'CANCELLED' } })
  await syncHouseStatusFromContracts(contract.houseId, userId)
  revalidateHouse(contract.houseId)
  revalidatePath('/contracts')
  return contract.status
}

/** Undo for moveOutTenant: restore the lease status and the house as Rentado. */
export async function undoMoveOutTenant(contractId: string, status: 'ACTIVE' | 'EXPIRED') {
  const userId = await requireUserId()
  const contract = await prisma.contract.findFirst({
    where: { id: contractId, userId, status: 'CANCELLED' },
    select: { houseId: true },
  })
  if (!contract) return

  await prisma.contract.update({ where: { id: contractId }, data: { status } })
  await syncHouseStatusFromContracts(contract.houseId, userId)
  revalidateHouse(contract.houseId)
  revalidatePath('/contracts')
}
