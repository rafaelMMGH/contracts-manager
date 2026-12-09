'use server'

import { revalidatePath } from 'next/cache'
import { requireZipCode } from '@/lib/addressSuggestion'
import { prisma } from '@/lib/prisma'
import { leaseSelect } from '@/lib/houseContract'
import { houseStatusFrom, resolveLeases } from '@/lib/leaseRules'
import { assertOwned } from '@/lib/ownership'
import { isForeignKeyError } from '@/lib/prismaErrors'
import { requireUserId } from '@/lib/requireUserId'
import {
  deleteBlobPathnames,
  parseCoordsFromFormData,
  parseImagesFromFormData,
  syncHouseImages,
} from '@/lib/houseImages'
import { PropertyType, HouseStatus } from '@prisma/client'

function revalidateHousePaths(id?: string) {
  revalidatePath('/')
  revalidatePath('/houses')
  if (id) revalidatePath(`/houses/${id}`)
}

function requiredHouseName(formData: FormData): string {
  const name = ((formData.get('name') as string) || '').trim()
  if (!name) throw new Error('Nombre del inmueble requerido')
  return name
}

async function resolveHouseStatus(
  houseId: string | null,
  userId: string,
  formData: FormData
): Promise<HouseStatus> {
  if (houseId) {
    const house = await prisma.house.findFirst({
      where: { id: houseId, userId },
      select: { status: true, contracts: { select: leaseSelect } },
    })
    if (house && resolveLeases(house.contracts, house.status === 'RENTED').current) return 'RENTED'
  }

  const requested = formData.get('status') as HouseStatus
  if (requested === 'MAINTENANCE' || requested === 'AVAILABLE') return requested
  return 'AVAILABLE'
}

export async function createHouse(formData: FormData) {
  const userId = await requireUserId()
  const name = requiredHouseName(formData)
  const zipCode = requireZipCode(formData.get('zipCode'))
  const ownerId = formData.get('ownerId') as string
  await assertOwned(userId, { ownerId })
  const status = await resolveHouseStatus(null, userId, formData)
  const { latitude, longitude } = parseCoordsFromFormData(formData)
  const images = parseImagesFromFormData(formData, userId)

  const house = await prisma.house.create({
    data: {
      userId,
      ownerId,
      name,
      street: formData.get('street') as string,
      number: formData.get('number') as string,
      colony: formData.get('colony') as string,
      city: formData.get('city') as string,
      state: formData.get('state') as string,
      zipCode,
      latitude,
      longitude,
      propertyType: formData.get('propertyType') as PropertyType,
      status,
      notes: (formData.get('notes') as string) || null,
    },
  })

  if (images.length > 0) {
    await syncHouseImages(house.id, userId, images)
  }

  revalidateHousePaths()
}

export async function updateHouse(id: string, formData: FormData) {
  const userId = await requireUserId()
  const name = requiredHouseName(formData)
  const zipCode = requireZipCode(formData.get('zipCode'))
  const ownerId = formData.get('ownerId') as string
  await assertOwned(userId, { ownerId })
  const status = await resolveHouseStatus(id, userId, formData)
  const { latitude, longitude } = parseCoordsFromFormData(formData)
  const images = parseImagesFromFormData(formData, userId)

  const updated = await prisma.house.updateMany({
    where: { id, userId },
    data: {
      ownerId,
      name,
      street: formData.get('street') as string,
      number: formData.get('number') as string,
      colony: formData.get('colony') as string,
      city: formData.get('city') as string,
      state: formData.get('state') as string,
      zipCode,
      latitude,
      longitude,
      propertyType: formData.get('propertyType') as PropertyType,
      status,
      notes: (formData.get('notes') as string) || null,
    },
  })

  if (updated.count === 0) throw new Error('Inmueble no encontrado')

  await syncHouseImages(id, userId, images)
  revalidateHousePaths(id)
}

export type DeleteHouseResult =
  | { ok: true }
  | { ok: false; code: 'HAS_CONTRACTS' | 'NOT_FOUND' | 'RENTED' }

export async function deleteHouse(id: string): Promise<DeleteHouseResult> {
  const userId = await requireUserId()

  const house = await prisma.house.findFirst({
    where: { id, userId },
    select: {
      status: true,
      images: { select: { pathname: true } },
      contracts: { select: leaseSelect },
    },
  })
  if (!house) return { ok: false, code: 'NOT_FOUND' }

  const leases = resolveLeases(house.contracts, house.status === 'RENTED')
  if (houseStatusFrom(house.status, leases) === 'RENTED') {
    return { ok: false, code: 'RENTED' }
  }

  // Any contract, even a cancelled one, is history: the database refuses the delete.
  try {
    await prisma.house.deleteMany({ where: { id, userId } })
  } catch (err) {
    if (isForeignKeyError(err)) return { ok: false, code: 'HAS_CONTRACTS' }
    throw err
  }

  // Photos can't be restored, so they go only once the property is really gone.
  await deleteBlobPathnames(house.images.map((i) => i.pathname))
  revalidateHousePaths(id)
  return { ok: true }
}
