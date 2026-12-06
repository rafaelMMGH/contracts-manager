import { cache } from 'react'
import { prisma } from '@/lib/prisma'
import { displayStatusFrom, leaseToday, resolveLeases } from '@/lib/leaseRules'

export function houseLabel(h: { name: string | null; street: string; number: string }) {
  return h.name?.trim() || `${h.street} #${h.number}`
}

/**
 * Every property with its leases already worked out by the lease rules. All web
 * screens read from here, so their numbers can't disagree. Cached per request.
 * Newest edit first.
 */
export const getPortfolio = cache(async (userId: string) => {
  const today = leaseToday()
  const houses = await prisma.house.findMany({
    where: { userId },
    select: {
      id: true,
      name: true,
      street: true,
      number: true,
      colony: true,
      state: true,
      status: true,
      owner: { select: { id: true, name: true } },
      contracts: {
        select: {
          id: true,
          status: true,
          tenantId: true,
          rentPrice: true,
          depositPrice: true,
          startDate: true,
          startDateDay: true,
          deadline: true,
          expirationDate: true,
          terminatedOn: true,
          reopenedAt: true,
          signingDate: true,
          witnessName: true,
          witness2Name: true,
          tenant: { select: { fullName: true } },
        },
      },
    },
    orderBy: { updatedAt: 'desc' },
  })
  return {
    today,
    houses: houses.map((h) => {
      const leases = resolveLeases(h.contracts, h.status === 'RENTED', today)
      return { ...h, status: displayStatusFrom(h.status, leases), label: houseLabel(h), leases }
    }),
  }
})
