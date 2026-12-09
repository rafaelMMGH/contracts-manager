/**
 * The lease rules: the only place that decides when a lease ends, which leases
 * overlap and what state each one is in. Pure and client-safe, so forms,
 * screens and server actions always agree.
 *
 * Lease dates are calendar days stored at UTC midnight. The end date is the
 * last day of the lease, included.
 */
export const DAY_MS = 24 * 60 * 60 * 1000

/** "Por vencer": a lease ending within this many days. */
export const EXPIRY_WINDOW_DAYS = 60

/** Today's calendar day in Mexico, as UTC midnight (comparable with lease dates). */
export function leaseToday(now = new Date()): Date {
  return new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(now))
}

export function plusDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS)
}

/** Whole days from `today` to `date`; negative once past. */
export function daysUntil(date: Date, today: Date): number {
  return Math.ceil((date.getTime() - today.getTime()) / DAY_MS)
}

/**
 * Last day of a lease: the day before the anniversary (Jan 1 + 12 months =
 * Dec 31), or the month's last day when it is too short (Aug 31 + 6 = Feb 28).
 */
export function leaseEnd(start: Date, months: number): Date {
  const y = start.getUTCFullYear()
  const m = start.getUTCMonth() + months
  const dayBefore = Date.UTC(y, m, start.getUTCDate() - 1)
  const monthEnd = Date.UTC(y, m + 1, 0)
  return new Date(Math.min(dayBefore, monthEnd))
}

/** Whole months from `from` to `to`. */
export function monthsBetween(from: Date, to: Date) {
  let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth())
  if (to.getUTCDate() < from.getUTCDate()) months -= 1
  return months
}

/** "Quedan 5 meses", "Quedan 12 días", "Termina hoy". */
export function remainingLabel(today: Date, end: Date) {
  const days = daysUntil(end, today)
  if (days <= 0) return 'Termina hoy'
  if (days === 1) return 'Termina mañana'
  if (days < 31) return `Quedan ${days} días`
  const months = Math.max(1, monthsBetween(today, end))
  return months === 1 ? 'Queda 1 mes' : `Quedan ${months} meses`
}

type Term = {
  startDate: Date
  expirationDate: Date
  deadline: number
  /** Move-out day: the property is free from this day on. */
  terminatedOn?: Date | null
}

/**
 * Last day a lease really occupies (before its first day if it was called off
 * before starting). Leases made before the rule above end on
 * the anniversary itself (that date is printed on paper, so it stays), but
 * their renewal may start that same day.
 */
function lastOccupiedDay(l: Term): Date {
  return new Date(
    Math.min(
      l.expirationDate.getTime(),
      leaseEnd(l.startDate, l.deadline).getTime(),
      l.terminatedOn ? plusDays(l.terminatedOn, -1).getTime() : Infinity
    )
  )
}

/** First day of the lease that follows this one. */
export function renewalStart(l: Term): Date {
  return plusDays(lastOccupiedDay(l), 1)
}

export function leasesOverlap(a: Term, b: Term): boolean {
  const [endA, endB] = [lastOccupiedDay(a), lastOccupiedDay(b)]
  if (endA < a.startDate || endB < b.startDate) return false
  return a.startDate <= endB && b.startDate <= endA
}

type Signable = LeaseLike & Term

/** The signed lease a draft clashes with. Until its dates change, the draft can't be signed. */
export function blockingLease<T extends Signable>(draft: T, all: T[]): T | undefined {
  return all.find((o) => o.id !== draft.id && o.status !== 'DRAFT' && leasesOverlap(draft, o))
}

/** Drafts that can't be signed any more once `lease` is. */
export function draftsReplacedBy<T extends Signable>(lease: T, all: T[]): T[] {
  return all.filter((o) => o.id !== lease.id && o.status === 'DRAFT' && leasesOverlap(lease, o))
}

/**
 * - borrador: not signed; counts for nothing yet
 * - proximo: starts later
 * - vigente: in force today
 * - sinRenovar: ended, nothing follows it and the tenant hasn't left
 * - terminado: history
 */
export type LeaseState = 'borrador' | 'proximo' | 'vigente' | 'sinRenovar' | 'terminado'

export type LeaseLike = {
  id: string
  /** DRAFT = not signed. The other values all mean signed: dates decide. */
  status: 'DRAFT' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED'
  startDate: Date
  expirationDate: Date
  terminatedOn: Date | null
}

export type ResolvedLeases<T> = {
  /** The lease the property runs on: vigente, else the next one, else sin renovar. */
  current: T | null
  state: Exclude<LeaseState, 'borrador' | 'terminado'> | null
  /** Signed leases that haven't started, soonest first. */
  upcoming: T[]
  drafts: T[]
  /** The last tenant moved out and nobody followed: free, whatever status is saved. */
  vacated: boolean
  stateOf: (id: string) => LeaseState
}

/** Works out every lease of ONE property. `rented` is the property's saved status. */
export function resolveLeases<T extends LeaseLike>(
  leases: T[],
  rented: boolean,
  today = leaseToday()
): ResolvedLeases<T> {
  const drafts = leases.filter((l) => l.status === 'DRAFT')
  const signed = leases.filter((l) => l.status !== 'DRAFT')
  const open = signed.filter((l) => !l.terminatedOn || l.terminatedOn > today)
  // Leases the tenant lived in and left; called-off ones never count.
  const left = signed.filter((l) => l.terminatedOn && l.terminatedOn <= today && l.terminatedOn > l.startDate)
  const upcoming = open
    .filter((l) => l.startDate > today)
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
  // Only one counts per property: on a handover day the newer lease wins.
  const inForce = open
    .filter((l) => l.startDate <= today && l.expirationDate >= today)
    .sort((a, b) => b.startDate.getTime() - a.startDate.getTime())[0]

  const lastEnded = open
    .filter((l) => l.expirationDate < today)
    .sort((a, b) => b.expirationDate.getTime() - a.expirationDate.getTime())[0]
  // Someone who left after that lease ended closes it: it is history.
  const closed = left.some((l) => !lastEnded || l.terminatedOn! >= lastEnded.expirationDate)
  const lapsed =
    rented && !inForce && upcoming.length === 0 && !closed ? lastEnded : undefined

  const current = inForce ?? upcoming[0] ?? lapsed ?? null
  return {
    current,
    state: inForce ? 'vigente' : upcoming[0] ? 'proximo' : lapsed ? 'sinRenovar' : null,
    upcoming,
    drafts,
    vacated: !current && closed,
    stateOf: (id) =>
      drafts.some((l) => l.id === id)
        ? 'borrador'
        : id === inForce?.id
        ? 'vigente'
        : upcoming.some((l) => l.id === id)
          ? 'proximo'
          : id === lapsed?.id
            ? 'sinRenovar'
            : 'terminado',
  }
}

/**
 * Property status to show and save. Derived on read because a planned move-out
 * day arrives without anyone saving anything.
 */
export function houseStatusFrom<S extends 'AVAILABLE' | 'RENTED' | 'MAINTENANCE'>(
  saved: S,
  leases: Pick<ResolvedLeases<unknown>, 'current' | 'vacated'>
): S | 'RENTED' | 'AVAILABLE' {
  if (leases.current) return 'RENTED'
  return saved === 'RENTED' && leases.vacated ? 'AVAILABLE' : saved
}

/** What people see: a free property with a draft is Apartado. Never saved. */
export type HouseDisplayStatus = 'AVAILABLE' | 'RESERVED' | 'RENTED' | 'MAINTENANCE'

export function displayStatusFrom(
  saved: 'AVAILABLE' | 'RENTED' | 'MAINTENANCE',
  leases: Pick<ResolvedLeases<unknown>, 'current' | 'vacated' | 'drafts'>
): HouseDisplayStatus {
  const status = houseStatusFrom(saved, leases)
  return status === 'AVAILABLE' && leases.drafts.length > 0 ? 'RESERVED' : status
}
