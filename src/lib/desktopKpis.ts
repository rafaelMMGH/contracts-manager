import { prisma } from '@/lib/prisma'
import { lapsedContractWhere } from '@/lib/lapsedLeases'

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
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

  const [income, activeCount, totalHouses, rentedHouses, signedThisMonth, lapsed] = await Promise.all([
    // "Vigente" means in force today: past-due Activo rows count as sin renovar instead.
    prisma.contract.aggregate({
      where: { userId, status: 'ACTIVE', expirationDate: { gte: now } },
      _sum: { rentPrice: true },
    }),
    prisma.contract.count({ where: { userId, status: 'ACTIVE', expirationDate: { gte: now } } }),
    prisma.house.count({ where: { userId } }),
    prisma.house.count({ where: { userId, status: 'RENTED' } }),
    prisma.contract.count({ where: { userId, signingDate: { gte: monthStart } } }),
    prisma.contract.findMany({
      where: { userId, ...lapsedContractWhere(now) },
      select: { houseId: true, rentPrice: true, expirationDate: true },
      orderBy: { expirationDate: 'desc' },
    }),
  ])

  // One lapsed lease per house (the latest); older Vencido rows are history.
  const lapsedByHouse = new Map<string, number>()
  for (const c of lapsed) {
    if (!lapsedByHouse.has(c.houseId)) lapsedByHouse.set(c.houseId, Number(c.rentPrice))
  }
  const lapsedCount = lapsedByHouse.size
  const atRisk = Array.from(lapsedByHouse.values()).reduce((a, b) => a + b, 0)

  const occupancy = totalHouses > 0 ? Math.round((rentedHouses / totalHouses) * 100) : null

  const kpis: DesktopKpi[] = [
    {
      id: 'income',
      label: 'Renta vigente',
      value: money.format(Number(income._sum.rentPrice ?? 0)),
      caption:
        activeCount > 0
          ? `Pactada en ${plural(activeCount, 'contrato vigente', 'contratos vigentes')}`
          : 'Ningún contrato vigente',
      atRisk: lapsedCount > 0 ? money.format(atRisk) : undefined,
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
