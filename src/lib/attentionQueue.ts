import { prisma } from '@/lib/prisma'
import { addDays } from '@/lib/dates'
import { attachedContractWhere } from '@/lib/houseContract'
import { lapsedContractWhere } from '@/lib/lapsedLeases'
import { toLocalDateStr } from '@/lib/houseContract'
import type { ContractFormDefaults } from '@/app/(dashboard)/contracts/ContractFormFields'

const DAY_MS = 24 * 60 * 60 * 1000
const EXPIRY_WINDOW_DAYS = 60

export type AttentionAction =
  | { type: 'markExpired'; contractId: string }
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
  /** Same terms starting the day the old one ends (Renovar). */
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

function houseLabel(h: { name: string | null; street: string; number: string }) {
  return h.name?.trim() || `${h.street} #${h.number}`
}

function daysBetween(a: Date, b: Date) {
  return Math.ceil((b.getTime() - a.getTime()) / DAY_MS)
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
 * 1. Contracts past their expiration date on houses still rented (Activo or Vencido)
 * 2. Active contracts expiring within 60 days, soonest first
 * 3. Houses marked rented with no active or expired contract
 */
export async function getAttentionItems(userId: string): Promise<AttentionItem[]> {
  const now = new Date()
  const houseSelect = { id: true, name: true, street: true, number: true } as const

  const [activeContracts, orphanHouses] = await Promise.all([
    prisma.contract.findMany({
      where: {
        userId,
        OR: [
          // Ending within the window (or past due but not yet flipped to Vencido).
          { status: 'ACTIVE', expirationDate: { lte: addDays(now, EXPIRY_WINDOW_DAYS) } },
          // Sin renovar: Vencido while the house is still Rentado and nothing replaced it.
          lapsedContractWhere(now),
        ],
      },
      select: {
        id: true,
        status: true,
        expirationDate: true,
        rentPrice: true,
        depositPrice: true,
        startDate: true,
        startDateDay: true,
        deadline: true,
        witnessName: true,
        witness2Name: true,
        tenantId: true,
        tenant: { select: { fullName: true } },
        house: {
          select: {
            ...houseSelect,
            owner: { select: { name: true } },
            // To skip contracts that already have a renewal lined up.
            contracts: { where: { status: 'ACTIVE' }, select: { id: true, expirationDate: true } },
          },
        },
      },
      orderBy: { expirationDate: 'asc' },
    }),
    prisma.house.findMany({
      where: { userId, status: 'RENTED', contracts: { none: attachedContractWhere } },
      select: { ...houseSelect, owner: { select: { name: true } } },
      orderBy: { updatedAt: 'desc' },
    }),
  ])

  const expired: AttentionItem[] = []
  const expiring: AttentionItem[] = []

  // Only the latest lapsed lease per house shows (older Vencido ones are history).
  const latestExpired = new Map<string, Date>()
  for (const c of activeContracts) {
    if (c.status !== 'EXPIRED') continue
    const prev = latestExpired.get(c.house.id)
    if (!prev || c.expirationDate > prev) latestExpired.set(c.house.id, c.expirationDate)
  }

  for (const c of activeContracts) {
    if (c.status === 'EXPIRED' && latestExpired.get(c.house.id) !== c.expirationDate) continue
    // Already renewed: a later Activo contract exists on the same house.
    const renewed = c.house.contracts.some(
      (o) => o.id !== c.id && o.expirationDate > c.expirationDate
    )
    if (renewed) continue
    const days = daysBetween(now, c.expirationDate)
    const isPast = c.expirationDate < now
    const band = isPast ? 'expired' : bandFor(days)
    const place = houseLabel(c.house)
    const stamp = c.expirationDate.toISOString()
    const tenant = c.tenant.fullName
    const meta = `${place} · ${c.house.owner.name} · ${money.format(Number(c.rentPrice))}/mes`
    const renew: AttentionCommand = { type: 'sheet', mode: 'renew', href: renewHref(c.house.id), label: 'Renovar' }
    const pdf: AttentionCommand = { type: 'link', href: contractPdfHref(c.id), label: 'Ver contrato PDF' }
    const edit: AttentionCommand = { type: 'sheet', mode: 'edit', href: editHref(c.house.id), label: 'Editar contrato' }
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
      houseId: c.house.id,
      houseLabel: place,
      tenantName: tenant,
      contractId: c.id,
      edit: { ...terms, status: c.status },
      renew: { ...terms, startDate: toLocalDateStr(c.expirationDate) },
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
          { type: 'moveOut', contractId: c.id, houseId: c.house.id, label: 'El inquilino se fue: liberar inmueble' },
          ...(c.status === 'ACTIVE'
            ? [{ type: 'markExpired', contractId: c.id, label: 'Marcar como terminado' } as AttentionCommand]
            : []),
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

  const orphans: AttentionItem[] = orphanHouses.map((h) => ({
    key: `orphan:${h.id}`,
    kind: 'orphan',
    severity: 'notice',
    band: null,
    days: null,
    subject: houseLabel(h),
    title: `${houseLabel(h)} está rentado sin contrato`,
    due: 'sin contrato',
    meta: `${h.owner.name} · rentado sin ningún contrato`,
    primary: { type: 'sheet', mode: 'create', href: newContractHref(h.id), label: 'Crear contrato' },
    more: [{ type: 'markAvailable', houseId: h.id, label: 'Marcar como disponible' }],
    contract: {
      houseId: h.id,
      houseLabel: houseLabel(h),
      tenantName: null,
      contractId: null,
      edit: null,
      renew: null,
    },
  }))

  // Most overdue first.
  expired.sort((a, b) => (a.days ?? 0) - (b.days ?? 0))
  return [...expired, ...expiring, ...orphans]
}
