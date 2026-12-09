import { prisma } from '@/lib/prisma'

const LIMIT = 4

export type SidebarLink = { id: string; label: string; href: string; count?: number }

export type SidebarLinks = {
  recentHouses: SidebarLink[]
  topOwners: SidebarLink[]
  /** Properties with at least one photo and a map location, out of all properties. */
  completeness: { complete: number; total: number }
}

/** Web sidebar data: recent properties, top owners, and listing completeness. */
export async function getSidebarLinks(userId: string): Promise<SidebarLinks> {
  const [houses, owners, total, complete] = await Promise.all([
    prisma.house.findMany({
      where: { userId },
      select: { id: true, name: true, street: true, number: true },
      orderBy: { updatedAt: 'desc' },
      take: LIMIT,
    }),
    prisma.owner.findMany({
      where: { userId },
      select: { id: true, name: true, _count: { select: { houses: true } } },
      orderBy: [{ houses: { _count: 'desc' } }, { name: 'asc' }],
      take: LIMIT,
    }),
    prisma.house.count({ where: { userId } }),
    prisma.house.count({
      where: {
        userId,
        latitude: { not: null },
        longitude: { not: null },
        images: { some: {} },
      },
    }),
  ])

  return {
    recentHouses: houses.map((h) => ({
      id: h.id,
      label: h.name?.trim() || `${h.street} #${h.number}`,
      href: `/houses/${h.id}`,
    })),
    topOwners: owners.map((o) => ({
      id: o.id,
      label: o.name,
      href: `/owners?editar=${o.id}`,
      count: o._count.houses,
    })),
    completeness: { complete, total },
  }
}
