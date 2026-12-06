'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { syncHouseStatusFromContracts } from '@/lib/houseContract'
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
