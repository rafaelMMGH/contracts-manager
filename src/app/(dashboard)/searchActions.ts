'use server'

import { CONTRACT_STATE_LABEL } from '@/lib/contractStates'
import { getPortfolio } from '@/lib/portfolio'
import { prisma } from '@/lib/prisma'
import { requireUserId } from '@/lib/requireUserId'

export type SearchEntry = {
  id: string
  kind: 'contract' | 'house' | 'tenant' | 'owner'
  label: string
  detail: string
  href: string
  /** Houses only: no current or upcoming lease, so the "Nuevo contrato" picker can offer it. */
  free?: boolean
  /** Houses only: where "Nuevo contrato" lands (renewal sheet when the last lease lapsed). */
  newContractHref?: string
  /** Houses only: owner name, shown in the "Nuevo contrato" picker. */
  owner?: string
}

const HOUSE_STATUS: Record<string, string> = {
  AVAILABLE: 'Disponible',
  RENTED: 'Rentado',
  MAINTENANCE: 'Mantenimiento',
}


const shortDate = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  // Contract dates are stored at UTC midnight.
  timeZone: 'UTC',
})

/**
 * Everything the home search and the ⌘K palette can find. Loaded when either
 * opens; filtered client-side. Contracts match by tenant, property and owner.
 */
export async function getSearchIndex(): Promise<SearchEntry[]> {
  const userId = await requireUserId()
  const [{ houses }, tenants, owners] = await Promise.all([
    getPortfolio(userId),
    prisma.tenant.findMany({
      where: { userId },
      select: { id: true, fullName: true, phone: true },
      orderBy: { fullName: 'asc' },
    }),
    prisma.owner.findMany({
      where: { userId },
      select: { id: true, name: true, phone: true },
      orderBy: { name: 'asc' },
    }),
  ])

  const contracts = houses
    .flatMap((h) => h.contracts.map((c) => ({ c, h })))
    .sort((a, b) => a.c.expirationDate.getTime() - b.c.expirationDate.getTime())

  return [
    ...contracts.map(({ c, h }) => {
      const state = h.leases.stateOf(c.id)
      const when = {
        borrador: `inicia ${shortDate.format(c.startDate)}`,
        proximo: `inicia ${shortDate.format(c.startDate)}`,
        vigente: `vence ${shortDate.format(c.expirationDate)}`,
        sinRenovar: `venció ${shortDate.format(c.expirationDate)}`,
        terminado: `terminó ${shortDate.format(c.terminatedOn ?? c.expirationDate)}`,
      }[state]
      return {
        id: c.id,
        kind: 'contract' as const,
        label: `${c.tenant.fullName} · ${h.label}`,
        detail: `${h.owner.name} · ${CONTRACT_STATE_LABEL[state]} · ${when}`,
        href: `/houses/${h.id}`,
      }
    }),
    ...houses.map((h) => {
      const lapsed = h.leases.state === 'sinRenovar'
      return {
        id: h.id,
        kind: 'house' as const,
        label: h.label,
        detail: [
          h.name?.trim() ? `${h.street} #${h.number}` : h.colony,
          lapsed ? 'Sin renovar' : HOUSE_STATUS[h.status],
        ]
          .filter(Boolean)
          .join(' · '),
        href: `/houses/${h.id}`,
        free: lapsed || !h.leases.current,
        // Renewing (tenant editable) follows the ended lease; otherwise a blank contract.
        newContractHref: `/houses/${h.id}?contrato=${lapsed ? 'renovar' : 'nuevo'}`,
        owner: h.owner.name,
      }
    }),
    ...tenants.map((t) => ({
      id: t.id,
      kind: 'tenant' as const,
      label: t.fullName,
      detail: t.phone,
      href: `/tenants/${t.id}/edit`,
    })),
    ...owners.map((o) => ({
      id: o.id,
      kind: 'owner' as const,
      label: o.name,
      detail: o.phone,
      href: `/owners/${o.id}/edit`,
    })),
  ]
}
