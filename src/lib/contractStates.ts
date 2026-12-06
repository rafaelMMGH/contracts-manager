import type { LeaseState } from '@/lib/leaseRules'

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
