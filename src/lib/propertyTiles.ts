import { prisma } from '@/lib/prisma'
import type { HouseStatus } from '@prisma/client'

const MAX_TILES = 4

export type PropertyTile = {
  id: string
  name: string
  status: HouseStatus
  /** Rentado with only a Vencido contract: show "Sin renovar" instead of "Rentado". */
  lapsed: boolean
}

/** Web home "Inmuebles" list: total count plus the 4 most recently edited properties. */
export async function getPropertyTiles(
  userId: string
): Promise<{ total: number; tiles: PropertyTile[] }> {
  const now = new Date()
  const [total, houses] = await Promise.all([
    prisma.house.count({ where: { userId } }),
    prisma.house.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        street: true,
        number: true,
        status: true,
        contracts: {
          where: { status: { in: ['ACTIVE', 'EXPIRED'] } },
          select: { status: true, expirationDate: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: MAX_TILES,
    }),
  ])

  return {
    total,
    tiles: houses.map((h) => ({
      id: h.id,
      name: h.name?.trim() || `${h.street} #${h.number}`,
      status: h.status,
      // Same rule as lapsedContractWhere: rented, has a lease, none in force today.
      lapsed:
        h.status === 'RENTED' &&
        h.contracts.length > 0 &&
        !h.contracts.some((c) => c.status === 'ACTIVE' && c.expirationDate >= now),
    })),
  }
}
