import type { Prisma } from '@prisma/client'

/**
 * "Sin renovar": the latest lease on a house that is still Rentado has ended,
 * and no current contract replaces it. That covers Vencido contracts and
 * Activo ones past their end date that haven't been flipped to Vencido yet.
 * The tenant is most likely still living there, so the lease needs renewing
 * (or the house needs freeing).
 */
export function lapsedContractWhere(now: Date): Prisma.ContractWhereInput {
  const noCurrentContract = {
    status: 'RENTED' as const,
    contracts: { none: { status: 'ACTIVE' as const, expirationDate: { gte: now } } },
  }
  return {
    OR: [
      { status: 'EXPIRED', house: noCurrentContract },
      { status: 'ACTIVE', expirationDate: { lt: now }, house: noCurrentContract },
    ],
  }
}
