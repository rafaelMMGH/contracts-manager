'use client'

import { firstLetter } from '@/lib/tableGroups'
import { useEffect, useState, useTransition } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { Eye, Home, Pencil, Plus, Trash2 } from 'lucide-react'
import { Owner } from '@prisma/client'
import TablePage, { controlClass, TableIdentity, TableStatus } from '@/components/desktop/TablePage'
import SlideSheet from '@/components/SlideSheet'
import BuildingComplexPlus from '@/components/icons/BuildingComplexPlus'
import { useRegisterMobileCreate } from '@/components/mobile/MobileCreateContext'
import { HOUSE_STATUS_DOT, HOUSE_STATUS_LABEL } from '@/lib/contractStates'
import type { HouseDisplayStatus } from '@/lib/leaseRules'
import { notify } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { deleteHouse, createHouse, updateHouse } from './actions'
import HouseFormFields, { houseFormNote } from './HouseFormFields'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

interface House {
  id: string
  name: string | null
  street: string
  number: string
  colony: string
  city: string
  state: string
  zipCode: string
  status: HouseDisplayStatus
  propertyType: string
  notes: string | null
  ownerId: string
  owner: { name: string }
  hasContract: boolean
  latitude?: number | null
  longitude?: number | null
  images?: { url: string; pathname: string; sortOrder: number }[]
}

const STATUSES = Object.keys(HOUSE_STATUS_LABEL) as HouseDisplayStatus[]

const typeLabel: Record<string, string> = {
  RESIDENTIAL: 'Casa Habitación',
  COMMERCIAL:  'Comercio',
}

const houseTitle = (h: House) => h.name?.trim() || `${h.street} #${h.number}`

export default function HousesClient({ houses, owners }: { houses: House[]; owners: Owner[] }) {
  const router = useRouter()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<House | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [canSubmitHouse, setCanSubmitHouse] = useState(false)
  const [tab, setTab] = useState('all')
  // "Ver inmuebles" on an owner lands here with ?propietario=<id>.
  const searchParams = useSearchParams()
  const [ownerId, setOwnerId] = useState(() => searchParams.get('propietario') ?? '')
  const [type, setType] = useState('')
  const deletingHouse = houses.find(h => h.id === deletingId)

  function openCreate() { setEditing(null); setSheetOpen(true) }
  function openEdit(h: House) { setEditing(h); setSheetOpen(true) }
  function closeSheet() { setSheetOpen(false); setEditing(null) }

  useRegisterMobileCreate('Nuevo inmueble', BuildingComplexPlus, openCreate)

  // "Nuevo inmueble" links elsewhere in the app land here with ?nuevo=1.
  useEffect(() => {
    if (searchParams.get('nuevo') !== '1') return
    // Syncing from the URL: the link can be clicked while already on /houses.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    openCreate()
    router.replace('/houses', { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      try {
        if (editing) {
          await updateHouse(editing.id, fd)
          notify.updated('Inmueble')
        } else {
          await createHouse(fd)
          notify.created('Inmueble')
        }
        closeSheet()
        router.refresh()
      } catch {
        notify.saveError()
      }
    })
  }

  function handleDelete() {
    if (!deletingId) return
    const id = deletingId
    setDeletingId(null)
    startTransition(async () => {
      const result = await deleteHouse(id).catch(() => null)
      if (!result) {
        notify.error('No se pudo eliminar el inmueble. Intenta de nuevo.')
        return
      }
      if (!result.ok) {
        if (result.code === 'RENTED') {
          notify.error('No se puede eliminar: el inmueble está rentado')
        } else if (result.code === 'HAS_CONTRACTS') {
          notify.error('No se puede eliminar: el inmueble tiene contratos')
        } else {
          notify.error('Este inmueble ya no existe. Actualiza la página.')
        }
        return
      }
      notify.deleted('Inmueble')
      router.refresh()
    })
  }

  const filtered = houses.filter(
    (h) => (!ownerId || h.ownerId === ownerId) && (!type || h.propertyType === type)
  )
  const knownAddresses = houses.map((h) => ({ ...h, label: houseTitle(h) }))
  const newButton = (
    <button type="button" onClick={openCreate} className="btn-primary shrink-0">
      <Plus className="size-3.5" strokeWidth={2.5} aria-hidden />
      Nuevo inmueble
    </button>
  )

  return (
    <div>
      <TablePage
        title="Inmuebles"
        description="Administra todos los inmuebles en renta"
        // With no properties yet, the empty state below holds the one main button.
        action={houses.length > 0 ? newButton : undefined}
        tableClassName="min-w-[400px]"
        tabs={[
          { id: 'all', label: 'Todos', count: filtered.length },
          ...STATUSES.map((s) => ({
            id: s,
            label: HOUSE_STATUS_LABEL[s],
            count: filtered.filter((h) => h.status === s).length,
          })),
        ]}
        activeTab={tab}
        onTabChange={setTab}
        rows={tab === 'all' ? filtered : filtered.filter((h) => h.status === tab)}
        rowLabel={houseTitle}
        searchText={(h) => `${h.name ?? ''} ${h.street} ${h.number} ${h.colony} ${h.city} ${h.owner.name}`}
        filters={[
          {
            label: 'Tipo',
            value: type,
            allLabel: 'Todos los tipos',
            options: Object.entries(typeLabel).map(([value, label]) => ({ value, label })),
            onChange: setType,
          },
          {
            label: 'Propietario',
            value: ownerId,
            allLabel: 'Todos los propietarios',
            options: owners.map((o) => ({ value: o.id, label: o.name })),
            onChange: setOwnerId,
          },
        ]}
        columns={[
          {
            id: 'house',
            label: 'Inmueble',
            sort: houseTitle,
            group: (h) => firstLetter(houseTitle(h)),
            keepWhenGrouped: true,
            className: 'w-[42%] max-w-0 max-lg:w-full',
            cell: (h) => (
              <TableIdentity
                thumb={
                  h.images?.[0] ? (
                    <Image src={h.images[0].url} alt="" fill sizes="36px" className="object-cover" />
                  ) : (
                    <Home className="size-4" strokeWidth={1.8} />
                  )
                }
                title={houseTitle(h)}
                subtitle={`${h.name?.trim() ? `${h.street} #${h.number}, ` : ''}${h.colony}, ${h.city}`}
                href={`/houses/${h.id}`}
              />
            ),
          },
          {
            id: 'status',
            label: 'Estado',
            sort: (h) => HOUSE_STATUS_LABEL[h.status],
            group: (h) => HOUSE_STATUS_LABEL[h.status],
            cell: (h) => (
              <TableStatus dot={HOUSE_STATUS_DOT[h.status]} dashed={h.status === 'RESERVED'}>
                {HOUSE_STATUS_LABEL[h.status]}
              </TableStatus>
            ),
          },
          {
            id: 'owner',
            label: 'Propietario',
            sort: (h) => h.owner.name,
            group: (h) => h.owner.name,
            className: 'w-[24%] max-w-0 truncate',
            columnClassName: 'max-lg:hidden',
            cell: (h) => h.owner.name,
          },
          {
            id: 'type',
            label: 'Tipo',
            sort: (h) => typeLabel[h.propertyType],
            group: (h) => typeLabel[h.propertyType],
            className: 'whitespace-nowrap',
            columnClassName: 'max-[1119px]:hidden',
            cell: (h) => typeLabel[h.propertyType],
          },
        ]}
        rowActions={(h) => [
          { label: 'Ver inmueble', icon: Eye, onSelect: () => router.push(`/houses/${h.id}`) },
          { label: 'Editar', icon: Pencil, onSelect: () => openEdit(h) },
          {
            label: 'Eliminar',
            icon: Trash2,
            destructive: true,
            onSelect: () => setDeletingId(h.id),
            unavailable:
              h.status === 'RENTED' || h.hasContract
                ? 'No se puede eliminar: tiene contratos'
                : undefined,
          },
        ]}
        exportName="inmuebles"
        exportColumns={[
          ['Nombre', (h) => h.name],
          ['Calle', (h) => h.street],
          ['Número', (h) => h.number],
          ['Colonia', (h) => h.colony],
          ['Ciudad', (h) => h.city],
          ['Estado', (h) => h.state],
          ['C.P.', (h) => h.zipCode],
          ['Propietario', (h) => h.owner.name],
          ['Tipo', (h) => typeLabel[h.propertyType]],
          ['Situación', (h) => HOUSE_STATUS_LABEL[h.status]],
        ]}
        empty={
          houses.length === 0 ? (
            <div className="flex flex-col items-center gap-4">
              {owners.length === 0 ? (
                <>
                  Registra primero al propietario; cada inmueble necesita uno.
                  <Link href="/owners?nuevo=1" className="btn-primary">
                    <Plus className="size-3.5" strokeWidth={2.5} aria-hidden />
                    Nuevo propietario
                  </Link>
                </>
              ) : (
                <>
                  Agrega tu primer inmueble para comenzar
                  {newButton}
                </>
              )}
            </div>
          ) : ownerId || type ? (
            <>
              <p>Ningún inmueble con estos filtros.</p>
              <button
                type="button"
                onClick={() => {
                  setOwnerId('')
                  setType('')
                }}
                className={cn(controlClass, 'mt-4')}
              >
                Quitar filtros
              </button>
            </>
          ) : (
            'Ningún inmueble con este estado.'
          )
        }
      />

      <SlideSheet
        open={sheetOpen}
        onClose={closeSheet}
        title={editing ? 'Editar inmueble' : 'Nuevo inmueble'}
        description={editing ? houseTitle(editing) : 'Con estos datos se llenan sus contratos'}
        footerNote={houseFormNote(canSubmitHouse, !editing)}
        width={640}
        footer={
          <>
            <button type="button" onClick={closeSheet} className={cn(controlClass, 'max-md:hidden')}>
              Cancelar
            </button>
            <button
              type="submit"
              form="house-form"
              disabled={isPending || !canSubmitHouse}
              className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isPending ? 'Guardando…' : editing ? 'Actualizar' : 'Crear inmueble'}
            </button>
          </>
        }
      >
        <form key={editing?.id ?? 'new'} id="house-form" onSubmit={handleSubmit} className="space-y-4">
          <HouseFormFields
            owners={owners}
            defaults={
              editing
                ? {
                    ...editing,
                    images: editing.images?.map((img) => ({
                      url: img.url,
                      pathname: img.pathname,
                    })),
                  }
                : undefined
            }
            showStatus={!!editing}
            hasContract={editing?.hasContract ?? false}
            knownAddresses={editing ? undefined : knownAddresses}
            onCanSubmitChange={setCanSubmitHouse}
          />
        </form>
      </SlideSheet>

      <AlertDialog
        open={deletingId !== null}
        onOpenChange={(open) => { if (!open) setDeletingId(null) }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              ¿Eliminar &ldquo;{deletingHouse ? houseTitle(deletingHouse) : ''}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-crit text-white hover:bg-crit/85">
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
