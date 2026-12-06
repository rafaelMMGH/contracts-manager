import { prisma } from '@/lib/prisma'

/**
 * Record ids sent by a form are only trusted once they are confirmed to belong
 * to the signed-in user. Call before saving a relation to another record.
 */
export async function assertOwned(
  userId: string,
  ids: { houseId?: string; tenantId?: string; ownerId?: string }
) {
  const select = { id: true } as const
  // `in` check, not truthiness: a missing form value must fail, not skip the check.
  const checks: Promise<{ id: string } | null>[] = []
  if ('houseId' in ids)
    checks.push(prisma.house.findFirst({ where: { id: ids.houseId || '', userId }, select }))
  if ('tenantId' in ids)
    checks.push(prisma.tenant.findFirst({ where: { id: ids.tenantId || '', userId }, select }))
  if ('ownerId' in ids)
    checks.push(prisma.owner.findFirst({ where: { id: ids.ownerId || '', userId }, select }))

  const found = await Promise.all(checks)
  if (found.some((r) => !r)) throw new Error('Registro no encontrado')
}
