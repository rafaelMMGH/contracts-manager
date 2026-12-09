import { toLocalDateStr } from '@/lib/houseContract'
import { blockingLease, draftsReplacedBy } from '@/lib/leaseRules'
import { leaseTermLabel } from '@/lib/contractStates'
import { daysUntil, EXPIRY_WINDOW_DAYS, renewalStart } from '@/lib/leaseRules'
import { getPortfolio } from '@/lib/portfolio'
import type { LeaseAction, LeaseTarget } from '@/components/leases/LeaseActionSheet'
import type { ContractFormDefaults } from '@/app/(dashboard)/contracts/ContractFormFields'

export type AttentionAction =
  | { type: 'link'; href: string }
  /** Opens the contract PDF in a new tab. */
  | { type: 'pdf'; contractId: string }
  | { type: 'markAvailable'; houseId: string }
  /** Opens the contract sheet in place; `href` is the house-page fallback. */
  | { type: 'sheet'; mode: ContractSheetMode; href: string }
  /** Opens the sign / end / delete sheet for this lease. */
  | { type: 'lease'; action: LeaseAction }

export type ContractSheetMode = 'renew' | 'edit' | 'create'

/** What the home contract sheet needs to open without leaving the page. */
export type AttentionContract = {
  houseId: string
  houseLabel: string
  houseState: string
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
export type AttentionBand = 'expired' | 'd15' | 'd30' | 'd60' | 'draft'

export type AttentionItem = {
  /**
   * Stable key for "Posponer". It includes the date that triggered the item,
   * so a snoozed row comes back early if its situation changes.
   */
  key: string
  kind: 'expired' | 'expiring' | 'draft' | 'orphan'
  severity: AttentionSeverity
  /** Horizon bucket; null for houses without a contract. */
  band: AttentionBand | null
  /** Days until expiration (negative once past); null for drafts and houses without a contract. */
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

const shortDate = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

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
export const newContractHref = (houseId: string) => `/houses/${houseId}?contrato=nuevo`

/**
 * Web home "Vencimientos" queue, most urgent first:
 * 1. Sin renovar: ended leases whose tenant is still there
 * 2. Leases ending within 60 days without a renewal, soonest first
 * 3. Falta firmar: drafts and leases being corrected
 * 4. Houses marked rented with no current lease
 */
export async function getAttentionItems(userId: string): Promise<AttentionItem[]> {
  const { today, houses } = await getPortfolio(userId)

  const expired: AttentionItem[] = []
  const expiring: AttentionItem[] = []

  for (const h of houses) {
    const { current: c, state, upcoming } = h.leases
    // A planned move-out leaves nothing to renew.
    // One being corrected is in Falta firmar.
    if (!c || state === 'proximo' || c.terminatedOn || c.reopenedAt) continue
    const days = daysUntil(c.expirationDate, today)
    const isPast = state === 'sinRenovar'
    if (!isPast && (upcoming.length > 0 || days > EXPIRY_WINDOW_DAYS)) continue

    const band = bandFor(days)
    const place = h.label
    const stamp = c.expirationDate.toISOString()
    const tenant = c.tenant.fullName
    // A draft that clashes with a signed lease is no renewal.
    const hasDraft = h.leases.drafts.some((d) => !blockingLease(d, h.contracts))
    const meta = `${place} · ${h.owner.name} · ${money.format(Number(c.rentPrice))}/mes${hasDraft ? ' · hay un borrador sin firmar' : ''}`
    // With a draft waiting, "Renovar" would only create a second one.
    const renew: AttentionCommand = hasDraft
      ? { type: 'link', href: `/houses/${h.id}`, label: 'Ver borrador' }
      : { type: 'sheet', mode: 'renew', href: renewHref(h.id), label: 'Renovar' }
    const target: LeaseTarget = { id: c.id, tenant, house: place, startDate: toLocalDateStr(c.startDate) }
    const correct: AttentionCommand = { type: 'lease', action: { kind: 'reopen', lease: target }, label: 'Corregir contrato' }
    const pdf: AttentionCommand = { type: 'pdf', contractId: c.id, label: 'Ver contrato PDF' }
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
      houseState: h.state,
      tenantName: tenant,
      contractId: c.id,
      edit: null,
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
          correct,
          pdf,
          { type: 'lease', action: { kind: 'terminate', lease: target }, label: 'El inquilino se fue: terminar contrato' },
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
        more: [
          correct,
          pdf,
          { type: 'lease', action: { kind: 'terminate', lease: target }, label: 'Terminar contrato' },
        ],
        contract,
      })
    }
  }

  const drafts = houses.flatMap((h) =>
    h.contracts
      .filter((c) => c.status === 'DRAFT' || c.reopenedAt)
      .map((c): AttentionItem => {
        const tenant = c.tenant.fullName
        const draft = c.status === 'DRAFT'
        const blocker = draft ? blockingLease(c, h.contracts) : undefined
        const lease: LeaseTarget = {
          id: c.id,
          tenant,
          house: h.label,
          startDate: toLocalDateStr(c.startDate),
          reopenedSigningDate: draft ? null : toLocalDateStr(c.signingDate),
          replaces: draftsReplacedBy(c, h.contracts).map((d) => ({
            id: d.id,
            label: leaseTermLabel(d.tenant.fullName, d.startDate, d.expirationDate),
          })),
        }
        const edit: AttentionCommand = { type: 'sheet', mode: 'edit', href: `/houses/${h.id}`, label: 'Editar datos' }
        const remove: AttentionCommand = { type: 'lease', action: { kind: 'delete', lease }, label: 'Eliminar borrador' }
        return {
          key: `draft:${c.id}:${c.reopenedAt?.toISOString() ?? ''}`,
          kind: 'draft',
          // The tenant may already be living there without a signed lease.
          severity: !blocker && c.startDate <= today ? 'warn' : 'notice',
          band: 'draft',
          days: null,
          subject: tenant,
          title: blocker
            ? `El borrador de ${tenant} ya no se puede firmar`
            : draft
              ? `Falta firmar el contrato de ${tenant}`
              : `Falta volver a firmar el contrato de ${tenant}`,
          due: blocker ? 'se cruza' : 'falta firmar',
          meta: blocker
            ? `${h.label} · se cruza con el contrato firmado de ${blocker.tenant.fullName}`
            : `${h.label} · empieza ${shortDate.format(c.startDate)} · ${money.format(Number(c.rentPrice))}/mes`,
          // Signing would only fail: delete it, or change its dates.
          primary: blocker ? remove : { type: 'lease', action: { kind: 'sign', lease }, label: 'Marcar como firmado' },
          more: blocker
            ? [edit, { type: 'pdf', contractId: c.id, label: 'Ver PDF' }]
            : [edit, { type: 'pdf', contractId: c.id, label: 'Ver PDF para imprimir' }, ...(draft ? [remove] : [])],
          contract: {
            houseId: h.id,
            houseLabel: h.label,
            houseState: h.state,
            tenantName: tenant,
            contractId: c.id,
            edit: {
              tenantId: c.tenantId,
              rentPrice: Number(c.rentPrice),
              depositPrice: Number(c.depositPrice),
              startDate: toLocalDateStr(c.startDate),
              startDateDay: c.startDateDay,
              deadline: c.deadline,
              witnessName: c.witnessName,
              witness2Name: c.witness2Name,
              endDate: toLocalDateStr(c.expirationDate),
            },
            renew: null,
          },
        }
      })
  )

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
        houseState: h.state,
        tenantName: null,
        contractId: null,
        edit: null,
        renew: null,
      },
    }))

  // Most overdue first, then the ones ending soonest.
  expired.sort((a, b) => (a.days ?? 0) - (b.days ?? 0))
  expiring.sort((a, b) => (a.days ?? 0) - (b.days ?? 0))
  return [...expired, ...expiring, ...drafts, ...orphans]
}
