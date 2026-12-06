import { notFound } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getMobileHouseDetail } from '@/lib/mobileHouses'
import MobileHouseDetail from '@/components/mobile/MobileHouseDetail'

export default async function HouseDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ contrato?: string; corregir?: string }>
}) {
  const [{ id }, { contrato, corregir }] = await Promise.all([params, searchParams])
  const session = await getServerSession(authOptions)
  const userId = session!.user.id

  const [detail, owners, tenants] = await Promise.all([
    getMobileHouseDetail(userId, id),
    prisma.owner.findMany({
      where: { userId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
    prisma.tenant.findMany({
      where: { userId },
      orderBy: { fullName: 'asc' },
      select: { id: true, fullName: true },
    }),
  ])

  if (!detail) notFound()

  // Renewal = a new contract on the same terms, starting right after the last one signed.
  const renewDefaults =
    detail.contractDefaults && detail.renewFrom
      ? {
          ...detail.contractDefaults,
          startDate: detail.renewFrom,
        }
      : null

  // ?contrato=renovar needs a contract; ?contrato=nuevo needs none.
  const hasContract = Boolean(detail.house.contractId)
  const initialContractSheet =
    contrato === 'renovar' && renewDefaults
      ? ('renew' as const)
      : contrato === 'nuevo' && !hasContract
        ? ('create' as const)
        : null

  /* No page-level ViewTransition: live root + shared image morph.
     Page slides ghost over the live tree and fight the photo morph. */
  return (
    <MobileHouseDetail
      house={detail.house}
      owners={owners}
      tenants={tenants}
      formDefaults={detail.formDefaults}
      leases={detail.leases}
      // ?corregir=<id>: a lease just reopened from the home queue.
      initialEditId={detail.leases.find((l) => l.id === corregir && l.reopened)?.id}
      initialContractSheet={initialContractSheet}
      renewDefaults={renewDefaults}
    />
  )
}
