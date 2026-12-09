import { describe, expect, it } from 'vitest'
import { blockingLease, daysUntil, draftsReplacedBy, houseStatusFrom, leaseEnd, leasesOverlap, leaseToday, renewalStart, resolveLeases, type LeaseLike } from './leaseRules'

const d = (s: string) => new Date(s)
const iso = (x: Date) => x.toISOString().slice(0, 10)
const term = (start: string, months: number, end?: string) => ({
  startDate: d(start),
  deadline: months,
  expirationDate: end ? d(end) : leaseEnd(d(start), months),
})
const lease = (id: string, start: string, end: string, left: string | null = null, status: LeaseLike['status'] = 'ACTIVE') => ({
  id, status, startDate: d(start), expirationDate: d(end), terminatedOn: left ? d(left) : null,
})

describe('leaseEnd', () => {
  it.each([
    ['2027-01-01', 12, '2027-12-31'],
    ['2027-03-15', 6, '2027-09-14'],
    ['2027-08-31', 6, '2028-02-29'],
    ['2026-08-31', 6, '2027-02-28'],
    ['2026-08-29', 6, '2027-02-28'],
    ['2027-03-31', 6, '2027-09-30'],
    ['2027-03-01', 12, '2028-02-29'],
  ])('%s + %i months ends %s', (start, months, end) => {
    expect(iso(leaseEnd(d(start), months))).toBe(end)
  })
})

describe('today', () => {
  it('uses the calendar day in Mexico, not UTC', () => {
    expect(iso(leaseToday(d('2027-01-01T03:00:00Z')))).toBe('2026-12-31')
    expect(iso(leaseToday(d('2027-01-01T12:00:00Z')))).toBe('2027-01-01')
  })
  it('counts whole days', () => {
    expect(daysUntil(d('2027-01-10'), d('2027-01-01'))).toBe(9)
    expect(daysUntil(d('2026-12-31'), d('2027-01-01'))).toBe(-1)
  })
})

describe('renewals and overlaps', () => {
  it('renews the day after the last day', () => {
    expect(iso(renewalStart(term('2027-01-01', 12)))).toBe('2028-01-01')
  })
  it('lets older leases renew on the printed end date', () => {
    const old = term('2026-01-01', 12, '2027-01-01')
    expect(iso(renewalStart(old))).toBe('2027-01-01')
    expect(leasesOverlap(old, term('2027-01-01', 12))).toBe(false)
    expect(leasesOverlap(old, term('2026-12-31', 12))).toBe(true)
  })
  it('detects shared days in either order', () => {
    const a = term('2027-01-01', 12)
    expect(leasesOverlap(a, term('2027-12-31', 6))).toBe(true)
    expect(leasesOverlap(term('2027-12-31', 6), a)).toBe(true)
    expect(leasesOverlap(a, term('2027-03-01', 3))).toBe(true)
    expect(leasesOverlap(a, term('2028-01-01', 6))).toBe(false)
  })
})

describe('resolveLeases', () => {
  const today = d('2027-06-15')

  it('is in force from the first day to the last, both included', () => {
    const l = lease('a', '2027-01-01', '2027-12-31')
    const on = (day: string) => resolveLeases([l], true, d(day)).state
    expect(on('2026-12-31')).toBe('proximo')
    expect(on('2027-01-01')).toBe('vigente')
    expect(on('2027-12-31')).toBe('vigente')
    expect(on('2028-01-01')).toBe('sinRenovar')
  })

  it('counts only the current lease when a renewal is already signed', () => {
    const r = resolveLeases(
      [lease('renewal', '2027-07-01', '2028-06-30'), lease('now', '2026-07-01', '2027-06-30')], true, today)
    expect(r.current?.id).toBe('now')
    expect(r.upcoming.map((l) => l.id)).toEqual(['renewal'])
    expect(r.stateOf('renewal')).toBe('proximo')
  })

  it('counts one lease on a shared handover day', () => {
    const r = resolveLeases(
      [lease('old', '2026-06-15', '2027-06-15'), lease('new', '2027-06-15', '2028-06-14')], true, today)
    expect(r.current?.id).toBe('new')
    expect(r.stateOf('old')).toBe('terminado')
  })

  it('shows only the latest ended lease as sin renovar', () => {
    const r = resolveLeases(
      [lease('1', '2025-01-01', '2025-12-31', null, 'EXPIRED'), lease('2', '2026-01-01', '2026-12-31')], true, today)
    expect(r.stateOf('2')).toBe('sinRenovar')
    expect(r.stateOf('1')).toBe('terminado')
  })

  it('frees the property when the tenant leaves after a renewal', () => {
    const r = resolveLeases(
      [lease('1', '2025-01-01', '2025-12-31', null, 'EXPIRED'), lease('2', '2026-01-01', '2026-12-31', '2027-02-10')], true, today)
    expect(r.current).toBeNull()
    expect(houseStatusFrom('RENTED', r)).toBe('AVAILABLE')
    expect(r.stateOf('1')).toBe('terminado')
  })

  it('ignores a mistaken lease ended inside the term of the right one', () => {
    const r = resolveLeases(
      [lease('right', '2026-01-01', '2026-12-31'), lease('typo', '2026-02-01', '2027-01-31', '2026-02-03')], true, today)
    expect(r.state).toBe('sinRenovar')
  })

  it('treats ended leases as history once the property is not rented', () => {
    expect(resolveLeases([lease('1', '2026-01-01', '2026-12-31')], false, today).current).toBeNull()
  })

  it('keeps a planned move-out rented until that day', () => {
    const l = lease('a', '2027-01-01', '2027-12-31', '2027-07-01')
    const on = (day: string) => resolveLeases([l], true, d(day))
    expect(on('2027-06-30').state).toBe('vigente')
    expect(on('2027-07-01').state).toBeNull()
    expect(houseStatusFrom('RENTED', on('2027-07-01'))).toBe('AVAILABLE')
    expect(leasesOverlap({ ...l, deadline: 12 }, term('2027-07-01', 6))).toBe(false)
    expect(leasesOverlap({ ...l, deadline: 12 }, term('2027-06-30', 6))).toBe(true)
  })

  it('ignores a lease called off before it started', () => {
    const off = lease('off', '2027-01-01', '2027-12-31', '2026-12-10')
    const r = resolveLeases([lease('old', '2026-01-01', '2026-12-31'), off], true, today)
    expect(r.current?.id).toBe('old')
    expect(r.state).toBe('sinRenovar')
    expect(leasesOverlap({ ...off, deadline: 12 }, term('2026-06-01', 12))).toBe(false)
  })

  it('does not count drafts', () => {
    const r = resolveLeases([lease('d', '2027-01-01', '2027-12-31', null, 'DRAFT')], false, today)
    expect(r.current).toBeNull()
    expect(r.drafts).toHaveLength(1)
    expect(r.stateOf('d')).toBe('borrador')
  })

  it('leaves a rented property without any lease as it is', () => {
    expect(houseStatusFrom('RENTED', resolveLeases([], true, today))).toBe('RENTED')
  })
})

describe('drafts that clash with a signed lease', () => {
  const withTerm = (l: ReturnType<typeof lease>, months: number) => ({ ...l, deadline: months })
  const signed = withTerm(lease('signed', '2026-12-08', '2027-06-07'), 6)
  const clash = withTerm(lease('clash', '2026-12-07', '2027-06-06', null, 'DRAFT'), 6)
  const renewal = withTerm(lease('renewal', '2027-06-08', '2027-12-07', null, 'DRAFT'), 6)
  const all = [signed, clash, renewal]

  it('blocks only the draft that shares days with a signed lease', () => {
    expect(blockingLease(clash, all)?.id).toBe('signed')
    expect(blockingLease(renewal, all)).toBeUndefined()
  })
  it('lists the drafts a signature would leave unsignable', () => {
    expect(draftsReplacedBy(clash, all).map((l) => l.id)).toEqual([])
    expect(draftsReplacedBy(signed, all).map((l) => l.id)).toEqual(['clash'])
    expect(draftsReplacedBy(renewal, all).map((l) => l.id)).toEqual([])
  })
  it('ignores a signed lease called off before it started', () => {
    const off = { ...signed, terminatedOn: d('2026-12-08') }
    expect(blockingLease(clash, [off, clash])).toBeUndefined()
  })
})
