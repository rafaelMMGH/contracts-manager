import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { getContractsIndex, type ContractRow } from '@/lib/contractsIndex'
import { LEASE_STATE_PRIORITY } from '@/lib/contractStates'
import { prisma } from '@/lib/prisma'
import TenantsClient from './TenantsClient'

const rank = (r: ContractRow) => LEASE_STATE_PRIORITY.indexOf(r.state)

export default async function TenantsPage() {
  const session = await getServerSession(authOptions)
  const userId = session!.user.id
  const [tenants, { rows }] = await Promise.all([
    prisma.tenant.findMany({
      where: { userId },
      orderBy: { fullName: 'asc' },
      include: { _count: { select: { contracts: true } } },
    }),
    getContractsIndex(userId),
  ])

  // Rows come by end date, so on a tie the latest lease wins.
  const leases = new Map<string, ContractRow>()
  for (const row of rows) {
    const best = leases.get(row.tenantId)
    if (!best || rank(row) <= rank(best)) leases.set(row.tenantId, row)
  }

  return (
    <TenantsClient
      tenants={tenants.map((t) => {
        const lease = leases.get(t.id)
        return {
          ...t,
          lease: lease ? { state: lease.state, house: lease.house, houseId: lease.houseId } : null,
        }
      })}
    />
  )
}
