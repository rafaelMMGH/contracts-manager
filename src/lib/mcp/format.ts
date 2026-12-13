/** Every list shows at most this many results; `offset` asks for the next ones. */
export const PAGE_SIZE = 25

export function textResult(text: string) {
  return { content: [{ type: 'text' as const, text }] }
}

/** For requests that can't be answered, so the model corrects itself instead of reporting it as data. */
export function errorResult(text: string) {
  return { ...textResult(text), isError: true }
}

/** One page of `items` as text, always with the total. `label` is plural: "Contratos". */
export function listResult<T>(label: string, items: T[], offset: number, line: (item: T) => string) {
  const total = items.length
  if (total === 0) return textResult(`${label}: ninguno coincide`)

  const page = items.slice(offset, offset + PAGE_SIZE)
  if (page.length === 0) return textResult(`${label}: no hay más resultados (${total} en total)`)

  const lines = [`${label}: ${total} en total`, ...page.map((item) => `- ${line(item)}`)]
  const next = offset + page.length
  if (next < total) lines.push(`Para ver más, usa offset ${next}`)
  return textResult(lines.join('\n'))
}

const normalize = (value: string) =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Every word of `search` must appear in some field. Ignores accents and case. */
export function matches(search: string | undefined, ...fields: string[]): boolean {
  const text = normalize(fields.join(' '))
  return normalize(search ?? '').split(/\s+/).every((word) => text.includes(word))
}

const day = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  // Contract dates are stored at UTC midnight: any other zone shows the day before.
  timeZone: 'UTC',
})
export const formatDay = (date: Date) => day.format(date)

// Up to two decimals: rents can have cents, and the model repeats what it reads.
const money = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})
export const formatMoney = (amount: number) => money.format(amount)

/** Link to the web app, which asks for a login. */
export const webUrl = (path: string) => `${(process.env.NEXTAUTH_URL ?? '').replace(/\/+$/, '')}${path}`
