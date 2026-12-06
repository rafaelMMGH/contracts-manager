import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { leaseSelect } from '@/lib/houseContract'
import { displayStatusFrom, resolveLeases } from '@/lib/leaseRules'
import HousesClient from './HousesClient'
import MobileHousesListRedirect from './MobileHousesListRedirect'

export default async function HousesPage() {
  const session = await getServerSession(authOptions)
  const [houses, owners] = await Promise.all([
    prisma.house.findMany({
      where: { userId: session!.user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        owner: { select: { name: true } },
        images: {
          orderBy: { sortOrder: 'asc' },
          select: { url: true, pathname: true, sortOrder: true },
        },
        contracts: {
          select: leaseSelect,
        },
      },
    }),
    prisma.owner.findMany({
      where: { userId: session!.user.id },
      orderBy: { name: 'asc' },
    }),
  ])

  const housesForClient = houses.map(({ contracts, ...house }) => {
    const leases = resolveLeases(contracts, house.status === 'RENTED')
    return {
      ...house,
      status: displayStatusFrom(house.status, leases),
      hasContract: leases.current !== null,
    }
  })

  return (
    <MobileHousesListRedirect>
      <HousesClient houses={housesForClient} owners={owners} />
    </MobileHousesListRedirect>
  )
}
