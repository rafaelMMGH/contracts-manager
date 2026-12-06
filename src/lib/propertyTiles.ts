import { getPortfolio } from '@/lib/portfolio'
import type { HouseDisplayStatus } from '@/lib/leaseRules'

const MAX_TILES = 4

export type PropertyTile = {
  id: string
  name: string
  status: HouseDisplayStatus
  /** Rentado on a lease that already ended: show "Sin renovar" instead of "Rentado". */
  lapsed: boolean
}

/** Web home "Inmuebles" list: total count plus the 4 most recently edited properties. */
export async function getPropertyTiles(
  userId: string
): Promise<{ total: number; tiles: PropertyTile[] }> {
  const { houses } = await getPortfolio(userId)
  return {
    total: houses.length,
    tiles: houses.slice(0, MAX_TILES).map((h) => ({
      id: h.id,
      name: h.label,
      status: h.status,
      lapsed: h.leases.state === 'sinRenovar',
    })),
  }
}
