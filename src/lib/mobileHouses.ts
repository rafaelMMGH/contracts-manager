import { prisma } from '@/lib/prisma'
import { blockingLease, draftsReplacedBy } from '@/lib/leaseRules'
import { leaseTermLabel } from '@/lib/contractStates'
import {
  houseTitle,
  houseAddress,
} from '@/components/mobile/housePlaceholders'
import type { MobileHouseDto } from '@/components/mobile/types'
import type { ContractFormDefaults } from '@/app/(dashboard)/contracts/ContractFormFields'
import { toLocalDateStr } from '@/lib/houseContract'
import {
  daysUntil,
  displayStatusFrom,
  EXPIRY_WINDOW_DAYS,
  leaseToday,
  renewalStart,
  resolveLeases,
  type HouseDisplayStatus,
  type LeaseState,
} from '@/lib/leaseRules'
import type { HouseImageItem } from '@/lib/houseImages'

function toBadgeStatus(
  houseStatus: HouseDisplayStatus,
  opts: { isPorVencer: boolean; isVencido: boolean }
): MobileHouseDto['badgeStatus'] {
  if (opts.isVencido) return 'vencido'
  if (opts.isPorVencer) return 'por_vencer'
  if (houseStatus === 'AVAILABLE') return 'disponible'
  if (houseStatus === 'RESERVED') return 'apartado'
  if (houseStatus === 'MAINTENANCE') return 'mantenimiento'
  return 'rentado'
}

function defaultDescription(
  propertyType: 'RESIDENTIAL' | 'COMMERCIAL',
  city: string,
  notes: string | null
): string {
  if (notes?.trim()) return notes.trim()
  const tipo =
    propertyType === 'RESIDENTIAL' ? 'Inmueble residencial' : 'Inmueble comercial'
  return `${tipo} en ${city}. Consulta el detalle para gestionar el contrato.`
}

type HouseContract = {
  id: string
  tenantId: string
  rentPrice: { toString(): string } | number
  depositPrice: { toString(): string } | number
  startDate: Date
  startDateDay: number
  deadline: number
  expirationDate: Date
  witnessName: string
  witness2Name: string
  status: 'DRAFT' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED'
  terminatedOn: Date | null
  terminationReason: string | null
  reopenedAt: Date | null
  signingDate: Date
  tenant: { fullName: string }
}

type HouseImageRow = {
  url: string
  pathname: string
  sortOrder: number
}

type HouseWithContract = {
  id: string
  ownerId: string
  name: string | null
  street: string
  number: string
  colony: string
  city: string
  state: string
  zipCode: string
  latitude: number | null
  longitude: number | null
  propertyType: 'RESIDENTIAL' | 'COMMERCIAL'
  status: 'AVAILABLE' | 'RENTED' | 'MAINTENANCE'
  notes: string | null
  contracts: HouseContract[]
  images: HouseImageRow[]
}

/** Fields needed to prefill HouseFormFields on edit. */
export type MobileHouseFormDefaults = {
  ownerId: string
  name: string | null
  street: string
  number: string
  colony: string
  city: string
  state: string
  zipCode: string
  propertyType: string
  status: string
  notes: string
  latitude: number | null
  longitude: number | null
  images: HouseImageItem[]
}

/** One lease on the property page. Dates are YYYY-MM-DD. */
export type HouseLease = {
  id: string
  tenant: string
  state: LeaseState
  /** Signed, but unlocked for a correction. */
  reopened: boolean
  signingDate: string
  startDate: string
  endDate: string
  moveOut: string | null
  moveOutReason: string | null
  rent: number
  defaults: ContractFormDefaults
  /** A draft whose days a signed lease already has: its tenant. It can't be signed as it is. */
  blockedBy: string | null
  /** Drafts that couldn't be signed any more once this one is. */
  replaces: { id: string; label: string }[]
  /** Earlier PDFs, newest first. */
  versions: { id: string; signedOn: string; reason: string | null }[]
}

/** What needs attention first, history last. */
const STATE_ORDER: LeaseState[] = ['sinRenovar', 'vigente', 'borrador', 'proximo', 'terminado']

export type MobileHouseDetailData = {
  house: MobileHouseDto
  formDefaults: MobileHouseFormDefaults
  contractDefaults: ContractFormDefaults | null
  leases: HouseLease[]
  /** First day a renewal can start (YYYY-MM-DD), after every lease already signed. */
  renewFrom: string | null
}

function toFormDefaults(
  house: Omit<HouseWithContract, 'status'> & { status: HouseDisplayStatus }
): MobileHouseFormDefaults {
  return {
    ownerId: house.ownerId,
    name: house.name,
    street: house.street,
    number: house.number,
    colony: house.colony,
    city: house.city,
    state: house.state,
    zipCode: house.zipCode,
    propertyType: house.propertyType,
    status: house.status,
    notes: house.notes ?? '',
    latitude: house.latitude,
    longitude: house.longitude,
    images: house.images.map((img) => ({
      url: img.url,
      pathname: img.pathname,
    })),
  }
}

function toContractDefaults(
  contract: HouseContract
): ContractFormDefaults {
  return {
    houseId: undefined,
    tenantId: contract.tenantId,
    rentPrice: Number(contract.rentPrice),
    depositPrice: Number(contract.depositPrice),
    startDate: toLocalDateStr(contract.startDate),
    startDateDay: contract.startDateDay,
    deadline: contract.deadline,
    witnessName: contract.witnessName,
    witness2Name: contract.witness2Name,
    endDate: toLocalDateStr(contract.expirationDate),
  }
}

/** Rentado ↔ Disponible from the lease rules (Mantenimiento sticky), without writing. */
function withLeases(h: HouseWithContract, today: Date) {
  const leases = resolveLeases(h.contracts, h.status === 'RENTED', today)
  const status = leases.current ? 'RENTED' : h.status === 'RENTED' ? 'AVAILABLE' : h.status
  return { ...h, status: displayStatusFrom(status, leases), leases }
}

function toMobileHouseDto(house: ReturnType<typeof withLeases>, today: Date): MobileHouseDto {
  const { current: contract, state, upcoming } = house.leases
  const isVencido = state === 'sinRenovar'
  // With a renewal lined up there is nothing to do.
  const isPorVencer =
    state === 'vigente' &&
    upcoming.length === 0 &&
    !contract!.terminatedOn &&
    daysUntil(contract!.expirationDate, today) <= EXPIRY_WINDOW_DAYS
  const rentMxn = contract ? Number(contract.rentPrice) : null
  const expiresInDays =
    isPorVencer && contract ? daysUntil(contract.expirationDate, today) : null

  const realImages = [...house.images]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((img) => img.url)
  // No stock photos: a house without photos shows the NoPhoto stand-in.
  const images = realImages

  return {
    id: house.id,
    name: house.name?.trim() || null,
    title: houseTitle(house.street, house.number, house.name),
    address: houseAddress(house.street, house.number, house.colony),
    city: house.city,
    propertyType: house.propertyType,
    houseStatus: house.status,
    badgeStatus: toBadgeStatus(house.status, { isPorVencer, isVencido }),
    rentMxn,
    image: images[0] ?? '',
    images,
    latitude: house.latitude,
    longitude: house.longitude,
    description: defaultDescription(house.propertyType, house.city, house.notes),
    expiresInDays,
    contractId: contract?.id ?? null,
    hasContract: Boolean(contract),
    isPorVencer,
    contractState: state,
    contractTenantName: contract?.tenant.fullName ?? null,
  }
}

const houseInclude = {
  images: {
    orderBy: { sortOrder: 'asc' as const },
    select: { url: true, pathname: true, sortOrder: true },
  },
  contracts: {
    select: {
      id: true,
      tenantId: true,
      rentPrice: true,
      depositPrice: true,
      startDate: true,
      startDateDay: true,
      deadline: true,
      expirationDate: true,
      terminatedOn: true,
      terminationReason: true,
      reopenedAt: true,
      signingDate: true,
      witnessName: true,
      witness2Name: true,
      status: true,
      tenant: { select: { fullName: true } },
    },
  },
}

export async function getMobileHouses(userId: string): Promise<MobileHouseDto[]> {
  const today = leaseToday()
  const houses = await prisma.house.findMany({
    where: { userId },
    include: houseInclude,
    orderBy: { createdAt: 'desc' },
  })

  // Contract mutations keep house status in sync; here we only derive it for display.
  return houses.map((h) => toMobileHouseDto(withLeases(h, today), today))
}

export async function getMobileHouseById(
  userId: string,
  houseId: string
): Promise<MobileHouseDto | null> {
  const detail = await getMobileHouseDetail(userId, houseId)
  return detail?.house ?? null
}

export async function getMobileHouseDetail(
  userId: string,
  houseId: string
): Promise<MobileHouseDetailData | null> {
  const today = leaseToday()
  const found = await prisma.house.findFirst({
    where: { id: houseId, userId },
    include: houseInclude,
  })
  if (!found) return null
  const house = withLeases(found, today)

  // PDFs replaced by a correction. Never loads the files themselves.
  const documents = await prisma.contractDocument.findMany({
    where: { contract: { houseId, userId }, reopenedAt: { not: null } },
    select: { id: true, contractId: true, signedOn: true, reopenReason: true },
    orderBy: { createdAt: 'desc' },
  })

  const contract = house.leases.current
  const last = house.leases.upcoming.at(-1) ?? contract

  return {
    house: toMobileHouseDto(house, today),
    formDefaults: toFormDefaults(house),
    contractDefaults: contract ? toContractDefaults(contract) : null,
    leases: found.contracts
      .map((c): HouseLease => ({
        id: c.id,
        tenant: c.tenant.fullName,
        state: house.leases.stateOf(c.id),
        reopened: c.reopenedAt !== null,
        signingDate: toLocalDateStr(c.signingDate),
        startDate: toLocalDateStr(c.startDate),
        endDate: toLocalDateStr(c.expirationDate),
        moveOut: c.terminatedOn ? toLocalDateStr(c.terminatedOn) : null,
        moveOutReason: c.terminationReason,
        rent: Number(c.rentPrice),
        defaults: toContractDefaults(c),
        blockedBy: (c.status === 'DRAFT' && blockingLease(c, found.contracts)?.tenant.fullName) || null,
        replaces: draftsReplacedBy(c, found.contracts).map((d) => ({
          id: d.id,
          label: leaseTermLabel(d.tenant.fullName, d.startDate, d.expirationDate),
        })),
        versions: documents
          .filter((d) => d.contractId === c.id)
          .map((d) => ({ id: d.id, signedOn: toLocalDateStr(d.signedOn), reason: d.reopenReason })),
      }))
      .sort(
        (a, b) =>
          STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state) ||
          b.startDate.localeCompare(a.startDate)
      ),
    renewFrom: last ? toLocalDateStr(renewalStart(last)) : null,
  }
}
