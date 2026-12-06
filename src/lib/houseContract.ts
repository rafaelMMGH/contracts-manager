import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { resolveLeases } from '@/lib/leaseRules'

/** What the lease rules need from each contract. */
export const leaseSelect = {
  id: true,
  status: true,
  startDate: true,
  expirationDate: true,
  deadline: true,
} as const

/**
 * The saved property status after a lease change: Rentado while a lease runs on
 * it, Disponible once none does. Mantenimiento without a lease stays.
 */
export async function syncHouseStatusFromContracts(
  houseId: string,
  userId: string,
  db: Prisma.TransactionClient = prisma
) {
  const house = await db.house.findFirst({
    where: { id: houseId, userId },
    select: { status: true, contracts: { select: leaseSelect } },
  })
  if (!house) return

  const { current } = resolveLeases(house.contracts, house.status === 'RENTED')
  if (current && house.status !== 'RENTED')
    await db.house.update({ where: { id: houseId }, data: { status: 'RENTED' } })
  if (!current && house.status === 'RENTED')
    await db.house.update({ where: { id: houseId }, data: { status: 'AVAILABLE' } })
}

/** YYYY-MM-DD for a lease date. Lease dates are UTC midnight, so they are read in UTC. */
export function toLocalDateStr(date: Date) {
  return date.toISOString().slice(0, 10)
}
