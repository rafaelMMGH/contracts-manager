'use client'

import { firstLetter } from '@/lib/tableGroups'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Eye,
  List,
  Mail,
  Pencil,
  Phone,
  Plus,
  Trash2,
  UserRound,
  UserStar,
} from 'lucide-react'
import TablePage, { controlClass, TableIdentity } from '@/components/desktop/TablePage'
import SlideSheet from '@/components/SlideSheet'
import { useRegisterMobileCreate } from '@/components/mobile/MobileCreateContext'
import { formatPhoneXxxXxxXxxx } from '@/lib/phone'
import { notify } from '@/lib/toast'
import { cn, initials } from '@/lib/utils'
import { deleteOwner, createOwner, updateOwner } from './actions'
import OwnerFormFields from './OwnerFormFields'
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

interface Owner {
  id: string
  name: string
  phone: string
  email: string | null
  address: string
  _count: { houses: number }
}

const SWIPE_REVEAL = 88
const SWIPE_OPEN_THRESHOLD = 44
const LONG_PRESS_MS = 480
const MOVE_CANCEL_PX = 10

function housesLabel(count: number) {
  return count === 1 ? '1 inmueble' : `${count} inmuebles`
}

function lightHaptic() {
  try {
    navigator.vibrate?.(10)
  } catch {
    /* unsupported */
  }
}

function OwnerMobileCard({
  owner,
  onEdit,
  onRequestDelete,
}: {
  owner: Owner
  onEdit: () => void
  onRequestDelete: () => void
}) {
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [pressed, setPressed] = useState(false)
  const gesture = useRef<{
    pointerId: number
    startX: number
    startY: number
    origin: number
    axis: 'none' | 'h' | 'v'
    longPressTimer: ReturnType<typeof setTimeout> | null
    longPressFired: boolean
  } | null>(null)

  const clearLongPress = useCallback(() => {
    const g = gesture.current
    if (g?.longPressTimer) {
      clearTimeout(g.longPressTimer)
      g.longPressTimer = null
    }
  }, [])

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    setPressed(true)
    gesture.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origin: offset,
      axis: 'none',
      longPressTimer: setTimeout(() => {
        const g = gesture.current
        if (!g || g.axis === 'h') return
        g.longPressFired = true
        clearLongPress()
        lightHaptic()
        setOffset(0)
        setPressed(false)
        onEdit()
      }, LONG_PRESS_MS),
      longPressFired: false,
    }
    setDragging(true)
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId || g.longPressFired) return

    const dx = e.clientX - g.startX
    const dy = e.clientY - g.startY

    if (g.axis === 'none') {
      if (Math.abs(dx) < MOVE_CANCEL_PX && Math.abs(dy) < MOVE_CANCEL_PX) return
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        g.axis = 'h'
        clearLongPress()
        setPressed(false)
      } else {
        g.axis = 'v'
        clearLongPress()
        setPressed(false)
        setDragging(false)
        return
      }
    }

    if (g.axis !== 'h') return

    const next = Math.min(0, Math.max(-SWIPE_REVEAL, g.origin + dx))
    setOffset(next)
  }

  function endGesture(e: ReactPointerEvent<HTMLDivElement>) {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return

    clearLongPress()
    setPressed(false)
    try {
      ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }

    if (!g.longPressFired && g.axis === 'h') {
      setOffset(offset <= -SWIPE_OPEN_THRESHOLD ? -SWIPE_REVEAL : 0)
    } else if (g.axis !== 'h') {
      setOffset(0)
    }

    setDragging(false)
    gesture.current = null
  }

  const phone = formatPhoneXxxXxxXxxx(owner.phone)
  const email = owner.email?.trim() || 'Sin correo'
  const deleteRevealed = offset < 0 && !pressed

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-[28px]',
        deleteRevealed && 'bg-[#FF3B30]'
      )}
    >
      <button
        type="button"
        onClick={() => {
          setOffset(0)
          onRequestDelete()
        }}
        className={cn(
          'absolute inset-y-0 right-0 flex w-[88px] items-center justify-center rounded-r-[28px] text-white transition-opacity duration-150',
          deleteRevealed
            ? 'bg-[#FF3B30] active:bg-[#E0352B]'
            : 'pointer-events-none bg-transparent opacity-0'
        )}
        aria-label={`Eliminar a ${owner.name}`}
        tabIndex={deleteRevealed ? 0 : -1}
        aria-hidden={!deleteRevealed}
      >
        <Trash2 className="size-5" strokeWidth={1.75} />
      </button>

      <div
        role="button"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endGesture}
        onPointerCancel={endGesture}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onEdit()
          }
        }}
        className={cn(
          'relative z-[1] flex gap-3.5 rounded-[28px] p-3.5 origin-center',
          'liquid-glass-tile',
          offset < 0 && 'liquid-glass-tile--opaque',
          'select-none touch-pan-y [-webkit-user-select:none] [-webkit-touch-callout:none]',
          'outline-none focus-visible:ring-2 focus-visible:ring-brand-500/35'
        )}
        style={{
          transform: `translate3d(${offset}px, 0, 0)`,
          scale: pressed ? 0.97 : 1,
          transition: dragging
            ? 'scale 160ms cubic-bezier(0.2, 0, 0, 1)'
            : 'transform 280ms cubic-bezier(0.32, 0.72, 0, 1), scale 160ms cubic-bezier(0.2, 0, 0, 1)',
        }}
        aria-label={`${owner.name}. Mantén pulsado para editar. Desliza a la izquierda para eliminar.`}
      >
        <div
          className="flex size-[5.25rem] shrink-0 items-center justify-center rounded-[22px] glass-orb text-[22px] font-semibold tracking-tight md:bg-brand-700 md:text-white"
          aria-hidden
        >
          {initials(owner.name)}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
          <div className="min-w-0 space-y-1">
            <p className="truncate text-[17px] font-semibold leading-tight tracking-tight text-text-primary">
              {owner.name}
            </p>
            <p className="mt-0 truncate text-[13px] leading-snug text-text-muted">
              {owner.address}
            </p>
          </div>

          <div className="mt-2.5 flex min-w-0 items-center gap-2.5 text-text-muted">
            <span className="flex min-w-0 max-w-[42%] items-center gap-1">
              <Phone className="size-3 shrink-0" strokeWidth={1.75} aria-hidden />
              <span className="truncate text-[11px] tabular-nums leading-none">
                {phone}
              </span>
            </span>
            <span className="flex min-w-0 flex-1 items-center gap-1">
              <Mail className="size-3 shrink-0" strokeWidth={1.75} aria-hidden />
              <span className="truncate text-[11px] leading-none">{email}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-shade/[0.06] px-2 py-1">
              <List className="size-3 shrink-0" strokeWidth={1.75} aria-hidden />
              <span className="text-[11px] font-medium tabular-nums leading-none text-text-primary">
                {owner._count.houses}
              </span>
            </span>
          </div>

          <p className="mt-2.5 text-[15px] font-semibold tabular-nums tracking-tight text-brand-700">
            {housesLabel(owner._count.houses)}
          </p>
        </div>
      </div>
    </div>
  )
}

export default function OwnersClient({ owners }: { owners: Owner[] }) {
  const router = useRouter()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<Owner | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [tab, setTab] = useState('all')
  const deletingOwner = owners.find((o) => o.id === deletingId)

  function openCreate() {
    setEditing(null)
    setSheetOpen(true)
  }
  function openEdit(o: Owner) {
    setEditing(o)
    setSheetOpen(true)
  }
  function closeSheet() {
    setSheetOpen(false)
    setEditing(null)
  }

  useRegisterMobileCreate('Nuevo propietario', UserRound, openCreate)

  // The home search's "Nuevo propietario" action lands here with ?nuevo=1; links to one person, with ?editar=<id>.
  const searchParams = useSearchParams()
  useEffect(() => {
    const editId = searchParams.get('editar')
    const toEdit = owners.find((o) => o.id === editId)
    if (searchParams.get('nuevo') !== '1' && !editId) return
    // Syncing from the URL: the link can be clicked while already on /owners.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (toEdit) openEdit(toEdit)
    else if (!editId) openCreate()
    router.replace('/owners', { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      try {
        if (editing) {
          await updateOwner(editing.id, fd)
          notify.updated('Propietario')
        } else {
          await createOwner(fd)
          notify.created('Propietario')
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
      try {
        if (!(await deleteOwner(id))) {
          notify.error('No se puede eliminar: el propietario tiene inmuebles registrados')
          return
        }
        notify.deleted('Propietario')
        router.refresh()
      } catch {
        notify.saveError()
      }
    })
  }

  const withHouses = owners.filter((o) => o._count.houses > 0)
  const newButton = (
    <button type="button" onClick={openCreate} className="btn-primary shrink-0">
      <Plus className="size-3.5" strokeWidth={2.5} aria-hidden />
      Nuevo propietario
    </button>
  )

  return (
    <div
      className={cn(
        'relative flex min-h-0 flex-col',
        owners.length === 0 && 'flex-1'
      )}
    >
      {owners.length === 0 ? (
        <div className="-mb-28 flex min-h-0 flex-1 flex-col pb-28 md:hidden">
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="mb-4 flex size-16 items-center justify-center rounded-full liquid-glass">
              <UserStar
                className="size-7 text-text-muted"
                strokeWidth={1.6}
              />
            </div>
            <p className="text-[15px] font-semibold text-text-primary">
              Sin propietarios
            </p>
          </div>
        </div>
      ) : (
        <ul className="flex flex-col gap-3 md:hidden">
          {owners.map((o, i) => (
            <li
              key={o.id}
              style={{
                animation: 'fadeSlideIn 0.4s cubic-bezier(0.2, 0, 0, 1) both',
                animationDelay: `${i * 60}ms`,
              }}
            >
              <OwnerMobileCard
                owner={o}
                onEdit={() => openEdit(o)}
                onRequestDelete={() => setDeletingId(o.id)}
              />
            </li>
          ))}
        </ul>
      )}

      <div className="hidden md:block">
        <TablePage
          title="Propietarios"
          description="Administra los propietarios de los inmuebles"
          action={newButton}
          tabs={[
            { id: 'all', label: 'Todos', count: owners.length },
            { id: 'with', label: 'Con inmuebles', count: withHouses.length },
            { id: 'without', label: 'Sin inmuebles', count: owners.length - withHouses.length },
          ]}
          activeTab={tab}
          onTabChange={setTab}
          rows={
            tab === 'with'
              ? withHouses
              : tab === 'without'
                ? owners.filter((o) => o._count.houses === 0)
                : owners
          }
          rowLabel={(o) => o.name}
          searchText={(o) =>
            `${o.name} ${o.phone} ${formatPhoneXxxXxxXxxx(o.phone)} ${o.email ?? ''} ${o.address}`
          }
          columns={[
            {
              id: 'name',
              label: 'Nombre',
              sort: (o) => o.name,
              group: (o) => firstLetter(o.name),
              keepWhenGrouped: true,
              className: 'w-[42%] max-w-0 max-lg:w-full',
              cell: (o) => (
                <TableIdentity thumb={initials(o.name)} title={o.name} subtitle={o.address} />
              ),
            },
            {
              id: 'houses',
              label: 'Inmuebles',
              sort: (o) => o._count.houses,
              group: (o) => String(o._count.houses),
              className: 'tabular-nums',
              columnClassName: 'max-lg:hidden',
              cell: (o) => o._count.houses,
            },
            {
              id: 'phone',
              label: 'Teléfono',
              sort: (o) => o.phone,
              className: 'whitespace-nowrap tabular-nums',
              cell: (o) => formatPhoneXxxXxxXxxx(o.phone),
            },
            {
              id: 'email',
              label: 'Correo',
              sort: (o) => o.email,
              className: 'w-[26%] max-w-0 truncate',
              columnClassName: 'max-[1119px]:hidden',
              cell: (o) => o.email || '—',
            },
          ]}
          rowActions={(o) => [
            {
              label: 'Ver inmuebles',
              icon: Eye,
              onSelect: () => router.push(`/houses?propietario=${o.id}`),
              unavailable: o._count.houses === 0 ? 'Sin inmuebles registrados' : undefined,
            },
            { label: 'Editar', icon: Pencil, onSelect: () => openEdit(o) },
            { label: 'Eliminar', icon: Trash2, destructive: true, onSelect: () => setDeletingId(o.id) },
          ]}
          tableClassName="min-w-[400px]"
          exportName="propietarios"
          exportColumns={[
            ['Nombre', (o) => o.name],
            ['Teléfono', (o) => formatPhoneXxxXxxXxxx(o.phone)],
            ['Correo', (o) => o.email],
            ['Domicilio', (o) => o.address],
            ['Inmuebles', (o) => o._count.houses],
          ]}
          empty={
            owners.length === 0 ? (
              <div className="flex flex-col items-center gap-4">
                Agrega tu primer propietario para comenzar
                {newButton}
              </div>
            ) : (
              'Ningún propietario en esta vista.'
            )
          }
        />
      </div>

      <SlideSheet
        open={sheetOpen}
        onClose={closeSheet}
        title={editing ? 'Editar propietario' : 'Nuevo propietario'}
        description={editing ? editing.name : 'Su nombre y domicilio aparecen en los contratos'}
        footerNote={editing ? undefined : 'Al guardar podrás asignarle inmuebles'}
        width={640}
        footer={
          <>
            <button type="button" onClick={closeSheet} className={cn(controlClass, 'max-md:hidden')}>
              Cancelar
            </button>
            <button
              type="submit"
              form="owner-form"
              disabled={isPending}
              className="btn-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isPending
                ? 'Guardando…'
                : editing
                  ? 'Guardar cambios'
                  : 'Crear propietario'}
            </button>
          </>
        }
      >
        <form
          key={editing?.id ?? 'new'}
          id="owner-form"
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <OwnerFormFields
            defaults={editing ?? undefined}
            others={owners.filter((o) => o.id !== editing?.id)}
          />
        </form>
      </SlideSheet>

      <AlertDialog
        open={deletingId !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingId(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              ¿Eliminar a &ldquo;{deletingOwner?.name}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-crit text-white hover:bg-crit/85"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
