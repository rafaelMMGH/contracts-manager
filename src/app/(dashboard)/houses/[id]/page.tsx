import { notFound } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getMobileHouseDetail } from '@/lib/mobileHouses'
import MobileHouseDetail from '@/components/mobile/MobileHouseDetail'
import { findAttachedContract, toLocalDateStr } from '@/lib/houseContract'

export default async function HouseDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ contrato?: string }>
}) {
  const [{ id }, { contrato }] = await Promise.all([params, searchParams])
  const session = await getServerSession(authOptions)
  const userId = session!.user.id

  const [detail, owners, tenants, attached] = await Promise.all([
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
    findAttachedContract(id, userId),
  ])

  if (!detail) notFound()

  // Renewal = a new contract on the same terms, starting the day the current one ends.
  const renewDefaults =
    detail.contractDefaults && attached
      ? {
          ...detail.contractDefaults,
          startDate: toLocalDateStr(attached.expirationDate),
          status: undefined,
        }
      : null

  // ?contrato=editar|renovar need a contract; ?contrato=nuevo needs none.
  const hasContract = Boolean(detail.house.contractId)
  const initialContractSheet =
    contrato === 'editar' && hasContract
      ? ('edit' as const)
      : contrato === 'renovar' && renewDefaults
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
      contractDefaults={detail.contractDefaults}
      contractTenantName={detail.contractTenantName}
      initialContractSheet={initialContractSheet}
      renewDefaults={renewDefaults}
    />
  )
}
