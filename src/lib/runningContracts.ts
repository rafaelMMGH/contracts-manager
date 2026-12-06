import { prisma } from '@/lib/prisma'

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_ROWS = 3

export type RunningContract = {
  id: string
  houseId: string
  initials: string
  title: string
  meta: string
  /** 0–1 share of the contract term that has passed. */
  progress: number
  remaining: string
  /** Whole days until the end date. */
  daysLeft: number
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

function monthsBetween(from: Date, to: Date) {
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth())
  if (to.getDate() < from.getDate()) months -= 1
  return months
}

function remainingLabel(now: Date, end: Date) {
  const days = Math.ceil((end.getTime() - now.getTime()) / DAY_MS)
  if (days <= 1) return 'Termina hoy'
  if (days < 31) return `Quedan ${days} días`
  const months = Math.max(1, monthsBetween(now, end))
  return months === 1 ? 'Queda 1 mes' : `Quedan ${months} meses`
}

const money = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 0,
})

/**
 * Web home "Contratos en curso": active contracts that haven't passed their
 * end date (past-due ones live in the attention queue), closest to ending first.
 */
export async function getRunningContracts(
  userId: string
): Promise<{ total: number; rows: RunningContract[] }> {
  const now = new Date()
  const where = { userId, status: 'ACTIVE' as const, expirationDate: { gte: now } }

  const [total, contracts] = await Promise.all([
    prisma.contract.count({ where }),
    prisma.contract.findMany({
      where,
      select: {
        id: true,
        houseId: true,
        startDate: true,
        expirationDate: true,
        deadline: true,
        rentPrice: true,
        tenant: { select: { fullName: true } },
        house: { select: { name: true, street: true, number: true } },
      },
      orderBy: { expirationDate: 'asc' },
      take: MAX_ROWS,
    }),
  ])

  const rows = contracts.map((c) => {
    const term = c.expirationDate.getTime() - c.startDate.getTime()
    const elapsed = now.getTime() - c.startDate.getTime()
    const progress = term > 0 ? Math.min(1, Math.max(0, elapsed / term)) : 1
    const month = Math.min(c.deadline, Math.max(1, monthsBetween(c.startDate, now) + 1))
    const place = c.house.name?.trim() || `${c.house.street} #${c.house.number}`
    const started = c.startDate > now

    return {
      id: c.id,
      houseId: c.houseId,
      initials: initials(c.tenant.fullName),
      title: `${c.tenant.fullName} · ${place}`,
      meta: `${started ? 'Aún no inicia' : `Mes ${month} de ${c.deadline}`} · ${money.format(
        Number(c.rentPrice)
      )}/mes`,
      progress,
      remaining: remainingLabel(now, c.expirationDate),
      daysLeft: Math.max(0, Math.ceil((c.expirationDate.getTime() - now.getTime()) / DAY_MS)),
    }
  })

  return { total, rows }
}
