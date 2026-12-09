import type { HouseDisplayStatus, LeaseState } from '@/lib/leaseRules'

/**
 * One vocabulary for contract states on the web shell (DESIGN.md › Web shell ›
 * Contract states). The rules behind each state live in leaseRules.ts.
 */
export const CONTRACT_STATE_LABEL: Record<LeaseState, string> = {
  borrador: 'Borrador',
  proximo: 'Próximo',
  vigente: 'Vigente',
  sinRenovar: 'Sin renovar',
  terminado: 'Terminado',
}

/** Which lease describes a tenant best when they have several. */
export const LEASE_STATE_PRIORITY: LeaseState[] = ['vigente', 'sinRenovar', 'proximo', 'borrador', 'terminado']

/** Status chips (DESIGN.md › Web shell › status). */
export const CONTRACT_STATE_STYLE: Record<LeaseState, { chip: string; dot: string }> = {
  borrador: { chip: 'border border-dashed border-border text-text-secondary', dot: 'bg-text-muted' },
  proximo: { chip: 'bg-black/[0.045] text-text-primary', dot: 'bg-brand-500' },
  vigente: { chip: 'bg-brand-50 text-brand-600', dot: 'bg-brand-500' },
  sinRenovar: { chip: 'bg-crit/10 text-crit', dot: 'bg-crit' },
  terminado: { chip: 'bg-black/[0.045] text-text-secondary', dot: 'bg-text-muted' },
}

export const HOUSE_STATUS_LABEL: Record<HouseDisplayStatus, string> = {
  AVAILABLE: 'Disponible',
  RESERVED: 'Apartado',
  RENTED: 'Rentado',
  MAINTENANCE: 'Mantenimiento',
}

const termDate = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** "dadadad · 7 dic 2026 a 6 jun 2027": tells apart drafts of the same tenant. */
export const leaseTermLabel = (tenant: string, start: Date, end: Date) =>
  `${tenant} · ${termDate.format(start)} a ${termDate.format(end)}`

/** Term bar fill: neutral with time left, amber then red as the end gets close. */
export function termTone(daysLeft: number) {
  if (daysLeft <= 15) return 'bg-crit'
  if (daysLeft <= 30) return 'bg-warn-fill'
  return 'bg-text-secondary/60'
}

export const HOUSE_STATUS_DOT: Record<HouseDisplayStatus, string> = {
  AVAILABLE: 'bg-ok-fill',
  RESERVED: 'bg-text-muted',
  RENTED: 'bg-brand-500',
  MAINTENANCE: 'bg-warn-fill',
}
