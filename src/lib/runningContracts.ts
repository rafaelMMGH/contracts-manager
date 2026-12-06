import { daysUntil } from '@/lib/leaseRules'
import { getPortfolio } from '@/lib/portfolio'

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
  let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth())
  if (to.getUTCDate() < from.getUTCDate()) months -= 1
  return months
}

function remainingLabel(today: Date, end: Date) {
  const days = daysUntil(end, today)
  if (days <= 0) return 'Termina hoy'
  if (days === 1) return 'Termina mañana'
  if (days < 31) return `Quedan ${days} días`
  const months = Math.max(1, monthsBetween(today, end))
  return months === 1 ? 'Queda 1 mes' : `Quedan ${months} meses`
}

const money = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 0,
})

/**
 * Web home "Contratos en curso": contracts in force today (ended ones live in
 * the attention queue), closest to ending first.
 */
export async function getRunningContracts(
  userId: string
): Promise<{ total: number; rows: RunningContract[] }> {
  const { today, houses } = await getPortfolio(userId)
  const running = houses
    .filter((h) => h.leases.state === 'vigente')
    .map((h) => {
      const c = h.leases.current!
      // A planned move-out is the real end.
      const end = c.terminatedOn && c.terminatedOn < c.expirationDate ? c.terminatedOn : c.expirationDate
      return { house: h, c, end }
    })
    .sort((a, b) => a.end.getTime() - b.end.getTime())

  const rows = running.slice(0, MAX_ROWS).map(({ house, c, end }) => {
    const term = c.expirationDate.getTime() - c.startDate.getTime()
    const elapsed = today.getTime() - c.startDate.getTime()
    const month = Math.min(c.deadline, monthsBetween(c.startDate, today) + 1)

    return {
      id: c.id,
      houseId: house.id,
      initials: initials(c.tenant.fullName),
      title: `${c.tenant.fullName} · ${house.label}`,
      meta: `Mes ${month} de ${c.deadline} · ${money.format(Number(c.rentPrice))}/mes`,
      progress: term > 0 ? Math.min(1, elapsed / term) : 1,
      remaining: remainingLabel(today, end),
      daysLeft: daysUntil(end, today),
    }
  })

  return { total: running.length, rows }
}
