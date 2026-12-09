import { daysUntil, EXPIRY_WINDOW_DAYS, type LeaseState } from '@/lib/leaseRules'
import { getPortfolio } from '@/lib/portfolio'

/** Same buckets as the home Vencimientos horizon, plus the full list. */
export type ContractBand = 'expired' | 'd15' | 'd30' | 'd60' | 'draft' | 'orphan'
export const CONTRACT_BANDS: ContractBand[] = ['expired', 'd15', 'd30', 'd60', 'draft', 'orphan']

export type ContractRow = {
  id: string
  houseId: string
  tenantId: string
  tenant: string
  house: string
  ownerId: string
  owner: string
  rent: number
  payDay: number
  start: Date
  expiration: Date
  /** Move-out day, past or planned. */
  moveOut: Date | null
  /** Days until expiration (negative once past). */
  days: number
  state: LeaseState
  band: Exclude<ContractBand, 'orphan'> | null
}

export type OrphanHouse = { id: string; name: string; owner: string; ownerId: string }

/** Every contract, by end date, plus rented properties without one. */
export async function getContractsIndex(userId: string) {
  const { today, houses } = await getPortfolio(userId)

  const rows = houses
    .flatMap((h) =>
      h.contracts.map((c): ContractRow => {
        const days = daysUntil(c.expirationDate, today)
        const state = h.leases.stateOf(c.id)
        let band: ContractRow['band'] = null
        if (state === 'borrador' || c.reopenedAt) band = 'draft'
        else if (c.terminatedOn) band = null
        else if (state === 'sinRenovar') band = 'expired'
        // With a renewal lined up there is nothing to do.
        else if (state === 'vigente' && h.leases.upcoming.length === 0 && days <= EXPIRY_WINDOW_DAYS)
          band = days <= 15 ? 'd15' : days <= 30 ? 'd30' : 'd60'
        return {
          id: c.id,
          houseId: h.id,
          tenantId: c.tenantId,
          tenant: c.tenant.fullName,
          house: h.label,
          ownerId: h.owner.id,
          owner: h.owner.name,
          rent: Number(c.rentPrice),
          payDay: c.startDateDay,
          start: c.startDate,
          expiration: c.expirationDate,
          moveOut: c.terminatedOn,
          days,
          state,
          band,
        }
      })
    )
    .sort((a, b) => a.expiration.getTime() - b.expiration.getTime())

  const orphans = houses
    .filter((h) => h.status === 'RENTED' && !h.leases.current)
    .map((h): OrphanHouse => ({ id: h.id, name: h.label, owner: h.owner.name, ownerId: h.owner.id }))

  return { rows, orphans }
}
