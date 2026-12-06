'use server'

import { CONTRACT_STATE_LABEL, type ContractState } from '@/lib/contractStates'
import { prisma } from '@/lib/prisma'
import { requireUserId } from '@/lib/requireUserId'

export type SearchEntry = {
  id: string
  kind: 'contract' | 'house' | 'tenant' | 'owner'
  label: string
  detail: string
  href: string
  /** Houses only: no Activo contract, so the "Nuevo contrato" picker can offer it. */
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
  const now = new Date()
  const [contracts, houses, tenants, owners] = await Promise.all([
    prisma.contract.findMany({
      where: { userId, status: { in: ['ACTIVE', 'EXPIRED'] } },
      select: {
        id: true,
        houseId: true,
        status: true,
        expirationDate: true,
        tenant: { select: { fullName: true } },
        house: {
          select: { name: true, street: true, number: true, owner: { select: { name: true } } },
        },
      },
      orderBy: { expirationDate: 'asc' },
    }),
    prisma.house.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        street: true,
        number: true,
        colony: true,
        status: true,
        owner: { select: { name: true } },
        contracts: { where: { status: { in: ['ACTIVE', 'EXPIRED'] } }, select: { status: true, expirationDate: true } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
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

  // Same states as the rest of the web shell (src/lib/contractStates.ts).
  const houseById = new Map(houses.map((h) => [h.id, h]))
  const latestEnded = new Map<string, { id: string; at: number }>()
  for (const c of contracts) {
    if (c.expirationDate >= now) continue
    const prev = latestEnded.get(c.houseId)
    if (!prev || c.expirationDate.getTime() > prev.at)
      latestEnded.set(c.houseId, { id: c.id, at: c.expirationDate.getTime() })
  }
  const stateOf = (c: (typeof contracts)[number]): ContractState => {
    if (c.status === 'ACTIVE' && c.expirationDate >= now) return 'vigente'
    const h = houseById.get(c.houseId)
    const inForce = h?.contracts.some((o) => o.status === 'ACTIVE' && o.expirationDate >= now)
    return h?.status === 'RENTED' && !inForce && latestEnded.get(c.houseId)?.id === c.id
      ? 'sinRenovar'
      : 'terminado'
  }

  return [
    ...contracts.map((c) => {
      const place = c.house.name?.trim() || `${c.house.street} #${c.house.number}`
      const state = stateOf(c)
      const verb = state === 'vigente' ? 'vence' : state === 'sinRenovar' ? 'venció' : 'terminó'
      return {
        id: c.id,
        kind: 'contract' as const,
        label: `${c.tenant.fullName} · ${place}`,
        detail: `${c.house.owner.name} · ${CONTRACT_STATE_LABEL[state]} · ${verb} ${shortDate.format(
          c.expirationDate
        )}`,
        href: `/houses/${c.houseId}`,
      }
    }),
    ...houses.map((h) => {
      const inForce = h.contracts.some((c) => c.status === 'ACTIVE' && c.expirationDate >= now)
      const address = `${h.street} #${h.number}`
      const name = h.name?.trim()
      return {
        id: h.id,
        kind: 'house' as const,
        label: name || address,
        detail: [
          name ? address : h.colony,
          // Rentado whose leases have all ended reads as "Sin renovar" (see lapsedLeases).
          h.status === 'RENTED' && h.contracts.length > 0 && !inForce
            ? 'Sin renovar'
            : HOUSE_STATUS[h.status],
        ]
          .filter(Boolean)
          .join(' · '),
        href: `/houses/${h.id}`,
        free: !inForce,
        // A lapsed lease is attached: renewing (tenant editable) replaces it; otherwise a blank contract.
        newContractHref:
          h.contracts.length > 0 ? `/houses/${h.id}?contrato=renovar` : `/houses/${h.id}?contrato=nuevo`,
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
