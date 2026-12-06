import { createHash } from 'crypto'
import { prisma } from '@/lib/prisma'

/** Keys contain emails and IPs, so only their hash is stored. */
const hash = (key: string) => createHash('sha256').update(key).digest('hex')

/**
 * Counts one hit and returns whether it is still within the limit. A single
 * atomic statement, so parallel requests on any instance can't slip past it.
 */
export async function hitRateLimit(key: string, limit: number, windowSeconds: number) {
  const [row] = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${hash(key)}, 1, now() + ${windowSeconds}::int * interval '1 second')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= now() THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= now() THEN EXCLUDED."resetAt" ELSE "RateLimit"."resetAt" END
    RETURNING "count"`
  return row.count <= limit
}

export async function clearRateLimit(key: string) {
  // Also sweeps expired rows, so the table stays small.
  await prisma.rateLimit.deleteMany({
    where: { OR: [{ key: hash(key) }, { resetAt: { lt: new Date() } }] },
  })
}

/** Gives one hit back (a successful login shouldn't count against its network). */
export async function refundRateLimit(key: string) {
  await prisma.rateLimit.updateMany({
    where: { key: hash(key), count: { gt: 0 } },
    data: { count: { decrement: 1 } },
  })
}
