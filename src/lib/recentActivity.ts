import { getPortfolio } from '@/lib/portfolio'
import { prisma } from '@/lib/prisma'

const LIMIT = 4

export type RecentKind = 'house' | 'tenant' | 'owner' | 'contract'

export type RecentItem = {
  key: string
  kind: RecentKind
  title: string
  meta: string
  href: string
}

const HOUSE_STATUS: Record<string, string> = {
  AVAILABLE: 'Disponible',
  RENTED: 'Rentado',
  MAINTENANCE: 'Mantenimiento',
}

const rtf = new Intl.RelativeTimeFormat('es-MX', { numeric: 'auto' })

/** "hace 5 min", "hace 2 horas", "ayer", "hace 5 días", "hace 3 meses". */
export function relativeTime(date: Date, now = new Date()) {
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 60) return 'justo ahora'
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute')
  if (abs < 86_400) return rtf.format(Math.round(seconds / 3600), 'hour')
  if (abs < 30 * 86_400) return rtf.format(Math.round(seconds / 86_400), 'day')
  if (abs < 365 * 86_400) return rtf.format(Math.round(seconds / (30 * 86_400)), 'month')
  return rtf.format(Math.round(seconds / (365 * 86_400)), 'year')
}

function place(h: { name: string | null; street: string; number: string }) {
  return h.name?.trim() || `${h.street} #${h.number}`
}

/** Web home "Recientes": the latest created or edited records of any type. */
export async function getRecentActivity(userId: string): Promise<RecentItem[]> {
  const recent = { orderBy: { updatedAt: 'desc' as const }, take: LIMIT }
  const houseSelect = { name: true, street: true, number: true } as const

  const [portfolio, houses, tenants, owners, contracts] = await Promise.all([
    getPortfolio(userId),
    prisma.house.findMany({
      where: { userId },
      select: { id: true, status: true, updatedAt: true, ...houseSelect },
      ...recent,
    }),
    prisma.tenant.findMany({
      where: { userId },
      select: { id: true, fullName: true, updatedAt: true },
      ...recent,
    }),
    prisma.owner.findMany({
      where: { userId },
      select: { id: true, name: true, updatedAt: true, _count: { select: { houses: true } } },
      ...recent,
    }),
    prisma.contract.findMany({
      where: { userId },
      select: {
        id: true,
        houseId: true,
        updatedAt: true,
        tenant: { select: { fullName: true } },
        house: { select: houseSelect },
      },
      ...recent,
    }),
  ])

  const now = new Date()
  const statusOf = new Map(portfolio.houses.map((h) => [h.id, h.status]))
  const items: (RecentItem & { at: Date })[] = [
    ...houses.map((h) => ({
      key: `house:${h.id}`,
      kind: 'house' as const,
      title: place(h),
      meta: `Inmueble · ${HOUSE_STATUS[statusOf.get(h.id) ?? h.status]} · ${relativeTime(h.updatedAt, now)}`,
      href: `/houses/${h.id}`,
      at: h.updatedAt,
    })),
    ...tenants.map((t) => ({
      key: `tenant:${t.id}`,
      kind: 'tenant' as const,
      title: t.fullName,
      meta: `Inquilino · ${relativeTime(t.updatedAt, now)}`,
      href: `/tenants/${t.id}/edit`,
      at: t.updatedAt,
    })),
    ...owners.map((o) => ({
      key: `owner:${o.id}`,
      kind: 'owner' as const,
      title: o.name,
      meta: `Propietario · ${o._count.houses} ${
        o._count.houses === 1 ? 'inmueble' : 'inmuebles'
      } · ${relativeTime(o.updatedAt, now)}`,
      href: `/owners/${o.id}/edit`,
      at: o.updatedAt,
    })),
    ...contracts.map((c) => ({
      key: `contract:${c.id}`,
      kind: 'contract' as const,
      title: `Contrato de ${c.tenant.fullName}`,
      meta: `Contrato · ${place(c.house)} · ${relativeTime(c.updatedAt, now)}`,
      href: `/houses/${c.houseId}`,
      at: c.updatedAt,
    })),
  ]

  return items
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, LIMIT)
    .map(({ key, kind, title, meta, href }) => ({ key, kind, title, meta, href }))
}
