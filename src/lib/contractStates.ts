/**
 * One vocabulary for contract states on the web shell (DESIGN.md › Web shell › Contract states).
 * Database enums (ACTIVE / EXPIRED / CANCELLED) stay as they are; only what people read changes.
 *
 * - Vigente: in force today (Activo with an end date today or later).
 * - Por vencer: a Vigente contract ending within 60 days (a band, not a separate state).
 * - Sin renovar: the latest lease of a house still Rentado, past its end date, nothing replacing it.
 * - Terminado: ended or cancelled, kept as history.
 */
export type ContractState = 'vigente' | 'sinRenovar' | 'terminado'

export const CONTRACT_STATE_LABEL: Record<ContractState, string> = {
  vigente: 'Vigente',
  sinRenovar: 'Sin renovar',
  terminado: 'Terminado',
}
