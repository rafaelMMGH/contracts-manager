import { toLocalDateStr } from '@/lib/houseContract'
import { daysUntil, EXPIRY_WINDOW_DAYS, renewalStart } from '@/lib/leaseRules'
import { getPortfolio } from '@/lib/portfolio'
import type { ContractFormDefaults } from '@/app/(dashboard)/contracts/ContractFormFields'

export type AttentionAction =
  | { type: 'link'; href: string }
  | { type: 'markAvailable'; houseId: string }
  /** Opens the contract sheet in place; `href` is the house-page fallback. */
  | { type: 'sheet'; mode: ContractSheetMode; href: string }
  /** Tenant moved out: close the lapsed lease and free the house. */
  | { type: 'moveOut'; contractId: string; houseId: string }

export type ContractSheetMode = 'renew' | 'edit' | 'create'

/** What the home contract sheet needs to open without leaving the page. */
export type AttentionContract = {
  houseId: string
  houseLabel: string
  tenantName: string | null
  contractId: string | null
  /** Current terms (Editar). */
  edit: ContractFormDefaults | null
  /** Same terms, starting right after the old one (Renovar). */
  renew: ContractFormDefaults | null
}

export type AttentionCommand = AttentionAction & { label: string }

/** How urgent a row is: crit = vencido or ≤ 15 días, warn = 16–30, notice = 31–60 or sin contrato. */
export type AttentionSeverity = 'crit' | 'warn' | 'notice'

/** 60-day horizon buckets shown above the queue. */
export type AttentionBand = 'expired' | 'd15' | 'd30' | 'd60'

export type AttentionItem = {
  /**
   * Stable key for "Posponer". It includes the date that triggered the item,
   * so a snoozed row comes back early if its situation changes.
   */
  key: string
  kind: 'expired' | 'expiring' | 'orphan'
  severity: AttentionSeverity
  /** Horizon bucket; null for houses without a contract. */
  band: AttentionBand | null
  /** Days until expiration (negative once past); null for houses without a contract. */
  days: number | null
  /** Who the row is about, for accessible button names ("Posponer … de Ana López"). */
  subject: string
  title: string
  meta: string
  primary: AttentionCommand
  /** Secondary commands, shown in the row's overflow menu. */
  more: AttentionCommand[]
  /** Screen-reader due phrase ("vencido hace 4 días"); the badge shows it visually. */
  due: string
  contract: AttentionContract
}

const money = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 0,
})

function bandFor(days: number): AttentionBand {
  if (days < 0) return 'expired'
  if (days <= 15) return 'd15'
  if (days <= 30) return 'd30'
  return 'd60'
}

function severityFor(band: AttentionBand): AttentionSeverity {
  return band === 'expired' || band === 'd15' ? 'crit' : band === 'd30' ? 'warn' : 'notice'
}

/** Deep links into the house detail, which owns contract editing (see MobileHouseDetail). */
/** Renovar creates a new contract on the same terms; the old one stays as history. */
export const renewHref = (houseId: string) => `/houses/${houseId}?contrato=renovar`
export const editHref = (houseId: string) => `/houses/${houseId}?contrato=editar`
export const newContractHref = (houseId: string) => `/houses/${houseId}?contrato=nuevo`
export const contractPdfHref = (contractId: string) => `/contracts/${contractId}/pdf`

/**
 * Web home "Vencimientos" queue, most urgent first:
 * 1. Sin renovar: ended leases whose tenant is still there
 * 2. Leases ending within 60 days without a renewal, soonest first
 * 3. Houses marked rented with no current lease
 */
export async function getAttentionItems(userId: string): Promise<AttentionItem[]> {
  const { today, houses } = await getPortfolio(userId)

  const expired: AttentionItem[] = []
  const expiring: AttentionItem[] = []

  for (const h of houses) {
    const { current: c, state, upcoming } = h.leases
    // A planned move-out leaves nothing to renew.
    if (!c || state === 'proximo' || c.terminatedOn) continue
    const days = daysUntil(c.expirationDate, today)
    const isPast = state === 'sinRenovar'
    if (!isPast && (upcoming.length > 0 || days > EXPIRY_WINDOW_DAYS)) continue

    const band = bandFor(days)
    const place = h.label
    const stamp = c.expirationDate.toISOString()
    const tenant = c.tenant.fullName
    const meta = `${place} · ${h.owner.name} · ${money.format(Number(c.rentPrice))}/mes`
    const renew: AttentionCommand = { type: 'sheet', mode: 'renew', href: renewHref(h.id), label: 'Renovar' }
    const pdf: AttentionCommand = { type: 'link', href: contractPdfHref(c.id), label: 'Ver contrato PDF' }
    const edit: AttentionCommand = { type: 'sheet', mode: 'edit', href: editHref(h.id), label: 'Editar contrato' }
    const terms: ContractFormDefaults = {
      tenantId: c.tenantId,
      rentPrice: Number(c.rentPrice),
      depositPrice: Number(c.depositPrice),
      startDate: toLocalDateStr(c.startDate),
      startDateDay: c.startDateDay,
      deadline: c.deadline,
      witnessName: c.witnessName,
      witness2Name: c.witness2Name,
    }
    const contract: AttentionContract = {
      houseId: h.id,
      houseLabel: place,
      tenantName: tenant,
      contractId: c.id,
      edit: { ...terms, endDate: toLocalDateStr(c.expirationDate) },
      renew: { ...terms, startDate: toLocalDateStr(renewalStart(c)) },
    }

    if (isPast) {
      const ago = Math.max(1, -days)
      const agoText = `${ago} ${ago === 1 ? 'día' : 'días'}`
      expired.push({
        key: `expired:${c.id}:${stamp}`,
        kind: 'expired',
        severity: 'crit',
        band,
        days: -ago,
        subject: tenant,
        title: `Contrato de ${tenant} sin renovar`,
        due: `venció hace ${agoText}`,
        meta,
        primary: renew,
        more: [
          edit,
          { type: 'moveOut', contractId: c.id, houseId: h.id, label: 'El inquilino se fue: liberar inmueble' },
          pdf,
        ],
        contract,
      })
    } else {
      expiring.push({
        key: `expiring:${c.id}:${stamp}`,
        kind: 'expiring',
        severity: severityFor(band),
        band,
        days: Math.max(0, days),
        subject: tenant,
        title: `Contrato de ${tenant}`,
        due: days <= 0 ? 'vence hoy' : days === 1 ? 'vence mañana' : `vence en ${days} días`,
        meta,
        primary: renew,
        more: [edit, pdf],
        contract,
      })
    }
  }

  const orphans: AttentionItem[] = houses
    .filter((h) => h.status === 'RENTED' && !h.leases.current)
    .map((h) => ({
      key: `orphan:${h.id}`,
      kind: 'orphan',
      severity: 'notice',
      band: null,
      days: null,
      subject: h.label,
      title: `${h.label} está rentado sin contrato`,
      due: 'sin contrato',
      meta: `${h.owner.name} · rentado sin contrato vigente`,
      primary: { type: 'sheet', mode: 'create', href: newContractHref(h.id), label: 'Crear contrato' },
      more: [{ type: 'markAvailable', houseId: h.id, label: 'Marcar como disponible' }],
      contract: {
        houseId: h.id,
        houseLabel: h.label,
        tenantName: null,
        contractId: null,
        edit: null,
        renew: null,
      },
    }))

  // Most overdue first, then the ones ending soonest.
  expired.sort((a, b) => (a.days ?? 0) - (b.days ?? 0))
  expiring.sort((a, b) => (a.days ?? 0) - (b.days ?? 0))
  return [...expired, ...expiring, ...orphans]
}
