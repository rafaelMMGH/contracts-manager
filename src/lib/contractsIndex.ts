import { prisma } from '@/lib/prisma'
import { attachedContractWhere } from '@/lib/houseContract'

const DAY_MS = 24 * 60 * 60 * 1000

/** Same buckets as the home Vencimientos horizon, plus the full list. */
export type ContractBand = 'expired' | 'd15' | 'd30' | 'd60' | 'orphan'
export const CONTRACT_BANDS: ContractBand[] = ['expired', 'd15', 'd30', 'd60', 'orphan']

export type ContractRowState = 'active' | 'lapsed' | 'expired' | 'cancelled'

export type ContractRow = {
  id: string
  houseId: string
  tenant: string
  house: string
  ownerId: string
  owner: string
  rent: number
  payDay: number
  expiration: Date
  /** Days until expiration (negative once past). */
  days: number
  state: ContractRowState
  band: Exclude<ContractBand, 'orphan'> | null
}

export type OrphanHouse = { id: string; name: string; owner: string; ownerId: string }

function houseLabel(h: { name: string | null; street: string; number: string }) {
  return h.name?.trim() || `${h.street} #${h.number}`
}

/**
 * Every contract with a state that matches the rest of the web shell:
 * Activo = in force today; Sin renovar = latest lease of a still-rented house
 * that ended with nothing replacing it; Vencido / Cancelado = history.
 */
export async function getContractsIndex(userId: string, now = new Date()) {
  const [contracts, orphans] = await Promise.all([
    prisma.contract.findMany({
      where: { userId },
      select: {
        id: true,
        status: true,
        rentPrice: true,
        startDateDay: true,
        expirationDate: true,
        tenant: { select: { fullName: true } },
        house: {
          select: {
            id: true,
            name: true,
            street: true,
            number: true,
            status: true,
            owner: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { expirationDate: 'asc' },
    }),
    prisma.house.findMany({
      where: { userId, status: 'RENTED', contracts: { none: attachedContractWhere } },
      select: { id: true, name: true, street: true, number: true, owner: { select: { id: true, name: true } } },
      orderBy: { updatedAt: 'desc' },
    }),
  ])

  // Per house: is anything in force today, and which ended lease is the latest?
  const inForce = new Set<string>()
  const latestEnded = new Map<string, { id: string; at: number }>()
  // Latest Activo end per house: an expiring lease with a renewal after it isn't due.
  const lastActiveEnd = new Map<string, number>()
  for (const c of contracts) {
    if (c.status === 'CANCELLED') continue
    if (c.status === 'ACTIVE')
      lastActiveEnd.set(c.house.id, Math.max(lastActiveEnd.get(c.house.id) ?? 0, c.expirationDate.getTime()))
    if (c.status === 'ACTIVE' && c.expirationDate >= now) inForce.add(c.house.id)
    if (c.expirationDate < now) {
      const prev = latestEnded.get(c.house.id)
      if (!prev || c.expirationDate.getTime() > prev.at)
        latestEnded.set(c.house.id, { id: c.id, at: c.expirationDate.getTime() })
    }
  }

  const rows: ContractRow[] = contracts.map((c) => {
    const days = Math.ceil((c.expirationDate.getTime() - now.getTime()) / DAY_MS)
    let state: ContractRowState
    if (c.status === 'CANCELLED') state = 'cancelled'
    else if (c.status === 'ACTIVE' && c.expirationDate >= now) state = 'active'
    else if (
      c.house.status === 'RENTED' &&
      !inForce.has(c.house.id) &&
      latestEnded.get(c.house.id)?.id === c.id
    )
      state = 'lapsed'
    else state = 'expired'

    let band: ContractRow['band'] = null
    if (state === 'lapsed') band = 'expired'
    else if (state === 'active' && (lastActiveEnd.get(c.house.id) ?? 0) > c.expirationDate.getTime()) band = null
    else if (state === 'active') band = days <= 15 ? 'd15' : days <= 30 ? 'd30' : days <= 60 ? 'd60' : null

    return {
      id: c.id,
      houseId: c.house.id,
      tenant: c.tenant.fullName,
      house: houseLabel(c.house),
      ownerId: c.house.owner.id,
      owner: c.house.owner.name,
      rent: Number(c.rentPrice),
      payDay: c.startDateDay,
      expiration: c.expirationDate,
      days,
      state,
      band,
    }
  })

  return {
    rows,
    orphans: orphans.map<OrphanHouse>((h) => ({
      id: h.id,
      name: houseLabel(h),
      owner: h.owner.name,
      ownerId: h.owner.id,
    })),
  }
}
