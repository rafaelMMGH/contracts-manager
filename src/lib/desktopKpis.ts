import { prisma } from '@/lib/prisma'
import { getPortfolio } from '@/lib/portfolio'

export type DesktopKpiId = 'income' | 'occupancy' | 'active'

export type DesktopKpi = {
  id: DesktopKpiId
  label: string
  value: string
  caption: string
  /**
   * Renta vigente only: monthly rent on leases sin renovar. Shown in red under
   * the value, so a $0 is never read without it (DESIGN.md › Contract states).
   */
  atRisk?: string
  /** Where the at-risk line leads (the Contratos list filtered to Sin renovar). */
  atRiskHref?: string
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`
}

const money = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 0,
})

/**
 * Web home "Cartera" summary: monthly rent, occupancy, contract activity.
 * Expiry risk is not here; the Vencimientos horizon owns it.
 */
export async function getDesktopKpis(userId: string): Promise<DesktopKpi[]> {
  const { today, houses } = await getPortfolio(userId)
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1))
  const signedThisMonth = await prisma.contract.count({
    where: { userId, status: { not: 'DRAFT' }, signingDate: { gte: monthStart } },
  })

  // One lease per property: a renewal signed early counts once it starts.
  const rentOf = (state: 'vigente' | 'sinRenovar') =>
    houses.filter((h) => h.leases.state === state).map((h) => Number(h.leases.current!.rentPrice))
  const sum = (rents: number[]) => rents.reduce((a, b) => a + b, 0)
  const active = rentOf('vigente')
  const lapsed = rentOf('sinRenovar')
  const activeCount = active.length
  const lapsedCount = lapsed.length
  const totalHouses = houses.length
  const rentedHouses = houses.filter((h) => h.status === 'RENTED').length

  const occupancy = totalHouses > 0 ? Math.round((rentedHouses / totalHouses) * 100) : null

  const kpis: DesktopKpi[] = [
    {
      id: 'income',
      label: 'Renta vigente',
      value: money.format(sum(active)),
      caption:
        activeCount > 0
          ? `Pactada en ${plural(activeCount, 'contrato vigente', 'contratos vigentes')}`
          : 'Ningún contrato vigente',
      atRisk: lapsedCount > 0 ? money.format(sum(lapsed)) : undefined,
      atRiskHref: lapsedCount > 0 ? '/contracts?vence=expired' : undefined,
    },
    {
      id: 'occupancy',
      label: 'Ocupación',
      value: occupancy === null ? '—' : `${occupancy}%`,
      caption:
        totalHouses > 0
          ? `${rentedHouses} ${rentedHouses === 1 ? 'rentado' : 'rentados'} de ${plural(totalHouses, 'inmueble', 'inmuebles')}`
          : 'Aún no tienes inmuebles',
    },
    {
      id: 'active',
      label: 'Contratos vigentes',
      value: String(activeCount),
      caption:
        signedThisMonth > 0
          ? `${plural(signedThisMonth, 'firmado', 'firmados')} este mes`
          : 'Ninguno firmado este mes',
    },
  ]

  return kpis
}
