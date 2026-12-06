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
