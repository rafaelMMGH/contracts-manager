export type KnownAddress = {
  label: string
  colony: string
  city: string
  state: string
  zipCode: string
}

/** A Mexican código postal: exactly five digits. */
export const isZipCode = (s: string) => /^\d{5}$/.test(s.trim())

/** For saves: the trimmed C.P., or an error the person can read. */
export function requireZipCode(value: unknown): string {
  if (typeof value !== 'string' || !isZipCode(value)) {
    throw new Error('El código postal debe tener 5 dígitos')
  }
  return value.trim()
}

const normalize = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * City, state and C.P. of a property already registered in the same colonia.
 * Null when there is none, or when the matches disagree ("Centro" exists in
 * every city): a wrong guess ends up in a contract. A C.P. that isn't five
 * digits is a typo, so it is never copied.
 */
export function suggestAddress(
  known: KnownAddress[],
  colony: string,
  /** Set once the person has picked them; only matches there count. */
  within?: { city?: string; state?: string }
): KnownAddress | null {
  const target = normalize(colony)
  if (!target) return null

  const matches = known.filter(
    (k) =>
      normalize(k.colony) === target &&
      isZipCode(k.zipCode) &&
      (within?.city === undefined || normalize(k.city) === normalize(within.city)) &&
      (within?.state === undefined || k.state === within.state)
  )
  const [first] = matches
  if (!first) return null

  const agree = matches.every(
    (m) =>
      m.zipCode.trim() === first.zipCode.trim() &&
      normalize(m.city) === normalize(first.city) &&
      m.state === first.state
  )
  return agree ? first : null
}
