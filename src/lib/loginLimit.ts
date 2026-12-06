import { clearRateLimit, hitRateLimit, refundRateLimit } from '@/lib/rateLimit'

/** Error code the login page turns into a "wait" message. */
export const TOO_MANY_ATTEMPTS = 'TooManyAttempts'

const WINDOW_SECONDS = 15 * 60
/** Per email and network, so a stranger elsewhere can't lock someone out. */
const MAX_PER_ACCOUNT = 5
/** Per network, against one password tried on many emails. Offices share an IP. */
const MAX_PER_IP = 30

type Headers = Record<string, string | string[] | undefined> | undefined

/** Vercel overwrites x-forwarded-for, so clients can't fake it there. */
export function clientIp(headers: Headers): string {
  const raw = headers?.['x-forwarded-for']
  const value = Array.isArray(raw) ? raw[0] : raw
  return value?.split(',')[0].trim() || 'unknown'
}

export function loginLimiter(email: string, ip: string) {
  const ipKey = `login:ip:${ip}`
  const accountKey = `login:account:${email.trim().toLowerCase()}:${ip}`
  return {
    /** Counts this attempt before the password is checked. */
    async allow() {
      if (!(await hitRateLimit(ipKey, MAX_PER_IP, WINDOW_SECONDS))) return false
      return hitRateLimit(accountKey, MAX_PER_ACCOUNT, WINDOW_SECONDS)
    },
    async succeeded() {
      await Promise.all([clearRateLimit(accountKey), refundRateLimit(ipKey)])
    },
  }
}
