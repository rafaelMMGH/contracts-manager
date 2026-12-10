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
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  List,
  Mail,
  Eye,
  Pencil,
  Phone,
  Plus,
  Trash2,
  UserRoundPlus,
  UsersRound,
} from 'lucide-react'
import TablePage, { controlClass, TableIdentity, TableStatus } from '@/components/desktop/TablePage'
import SlideSheet from '@/components/SlideSheet'
import { useRegisterMobileCreate } from '@/components/mobile/MobileCreateContext'
import { CONTRACT_STATE_LABEL, CONTRACT_STATE_STYLE, LEASE_STATE_PRIORITY } from '@/lib/contractStates'
import type { LeaseState } from '@/lib/leaseRules'
import { formatPhoneXxxXxxXxxx } from '@/lib/phone'
import { notify } from '@/lib/toast'
import { cn, initials } from '@/lib/utils'
import { deleteTenant, createTenant, updateTenant } from './actions'
import TenantFormFields from './TenantFormFields'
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

interface Tenant {
  id: string
  fullName: string
  phone: string
  email: string | null
  dateOfBirth: Date | null
  curpRfc: string | null
  currentAddress: string | null
  emergencyContactName: string | null
  emergencyContactPhone: string | null
  referenceName: string | null
  referencePhone: string | null
  referenceRelationship: string | null
  employerName: string | null
  employerPhone: string | null
  monthlyIncome: number | { toNumber: () => number } | null
  _count: { contracts: number }
  /** The lease that says where this tenant stands today, if any. */
  lease: { state: LeaseState; house: string; houseId: string } | null
}

const LEASE_TABS: [id: LeaseState | 'none', label: string][] = [
  ...LEASE_STATE_PRIORITY.map((s): [LeaseState, string] => [s, CONTRACT_STATE_LABEL[s]]),
  ['none', 'Sin contrato'],
]
const leaseTab = (t: Tenant) => t.lease?.state ?? 'none'

function toDateStr(d: Date | string | null) {
  if (!d) return undefined
  return new Date(d).toISOString().slice(0, 10)
}

function toNum(v: number | { toNumber: () => number } | null): string {
  if (!v) return ''
  return String(typeof v === 'object' ? v.toNumber() : v)
}

const SWIPE_REVEAL = 88
const SWIPE_OPEN_THRESHOLD = 44
const LONG_PRESS_MS = 480
const MOVE_CANCEL_PX = 10

function contractsLabel(count: number) {
  return count === 1 ? '1 contrato' : `${count} contratos`
}

function lightHaptic() {
  try {
    navigator.vibrate?.(10)
  } catch {
    /* unsupported */
  }
}

function TenantMobileCard({
  tenant,
  onEdit,
  onRequestDelete,
}: {
  tenant: Tenant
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

  const phone = formatPhoneXxxXxxXxxx(tenant.phone)
  const email = tenant.email?.trim() || 'Sin correo'
  const address = tenant.currentAddress?.trim() || 'Sin domicilio'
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
        aria-label={`Eliminar a ${tenant.fullName}`}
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
        aria-label={`${tenant.fullName}. Mantén pulsado para editar. Desliza a la izquierda para eliminar.`}
      >
        <div
          className="flex size-[5.25rem] shrink-0 items-center justify-center rounded-[22px] glass-orb text-[22px] font-semibold tracking-tight md:bg-brand-700 md:text-white"
          aria-hidden
        >
          {initials(tenant.fullName)}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
          <div className="min-w-0 space-y-1">
            <p className="truncate text-[17px] font-semibold leading-tight tracking-tight text-text-primary">
              {tenant.fullName}
            </p>
            <p className="mt-0 truncate text-[13px] leading-snug text-text-muted">
              {address}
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
                {tenant._count.contracts}
              </span>
            </span>
          </div>

          <p className="mt-2.5 text-[15px] font-semibold tabular-nums tracking-tight text-brand-700">
            {contractsLabel(tenant._count.contracts)}
          </p>
        </div>
      </div>
    </div>
  )
}

export default function TenantsClient({ tenants }: { tenants: Tenant[] }) {
  const router = useRouter()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<Tenant | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [tab, setTab] = useState('all')
  const deletingTenant = tenants.find((t) => t.id === deletingId)

  function openCreate() {
    setEditing(null)
    setSheetOpen(true)
  }
  function openEdit(t: Tenant) {
    setEditing(t)
    setSheetOpen(true)
  }
  function closeSheet() {
    setSheetOpen(false)
    setEditing(null)
  }

  useRegisterMobileCreate('Nuevo inquilino', UserRoundPlus, openCreate)

  // The home search's "Nuevo inquilino" action lands here with ?nuevo=1; links to one person, with ?editar=<id>.
  const searchParams = useSearchParams()
  useEffect(() => {
    const editId = searchParams.get('editar')
    const toEdit = tenants.find((t) => t.id === editId)
    if (searchParams.get('nuevo') !== '1' && !editId) return
    // Syncing from the URL: the link can be clicked while already on /tenants.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (toEdit) openEdit(toEdit)
    else if (!editId) openCreate()
    router.replace('/tenants', { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      try {
        if (editing) {
          await updateTenant(editing.id, fd)
          notify.updated('Inquilino')
        } else {
          await createTenant(fd)
          notify.created('Inquilino')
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
        if (!(await deleteTenant(id))) {
          notify.error('No se puede eliminar: el inquilino tiene contratos en su historial')
          return
        }
        notify.deleted('Inquilino')
        router.refresh()
      } catch {
        notify.saveError()
      }
    })
  }

  // Only tabs with someone in them; if the open one empties, fall back to all.
  const tabs = [
    { id: 'all', label: 'Todos', count: tenants.length },
    ...LEASE_TABS.map(([id, label]) => ({
      id,
      label,
      count: tenants.filter((t) => leaseTab(t) === id).length,
    })).filter((t) => t.count > 0),
  ]
  const activeTab = tabs.some((t) => t.id === tab) ? tab : 'all'
  const newButton = (
    <button type="button" onClick={openCreate} className="btn-primary shrink-0">
      <Plus className="size-3.5" strokeWidth={2.5} aria-hidden />
      Nuevo inquilino
    </button>
  )

  return (
    <div
      className={cn(
        'relative flex min-h-0 flex-col',
        tenants.length === 0 && 'flex-1'
      )}
    >
      {tenants.length === 0 ? (
        <div className="-mb-28 flex min-h-0 flex-1 flex-col pb-28 md:hidden">
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="mb-4 flex size-16 items-center justify-center rounded-full liquid-glass">
              <UsersRound
                className="size-7 text-text-muted"
                strokeWidth={1.6}
              />
            </div>
            <p className="text-[15px] font-semibold text-text-primary">
              Sin inquilinos
            </p>
          </div>
        </div>
      ) : (
        <ul className="flex flex-col gap-3 md:hidden">
          {tenants.map((t, i) => (
            <li
              key={t.id}
              style={{
                animation: 'fadeSlideIn 0.4s cubic-bezier(0.2, 0, 0, 1) both',
                animationDelay: `${i * 60}ms`,
              }}
            >
              <TenantMobileCard
                tenant={t}
                onEdit={() => openEdit(t)}
                onRequestDelete={() => setDeletingId(t.id)}
              />
            </li>
          ))}
        </ul>
      )}

      <div className="hidden md:block">
        <TablePage
          title="Inquilinos"
          description="Administra los inquilinos registrados"
          action={newButton}
          tabs={tabs}
          activeTab={activeTab}
          onTabChange={setTab}
          rows={activeTab === 'all' ? tenants : tenants.filter((t) => leaseTab(t) === activeTab)}
          rowLabel={(t) => t.fullName}
          searchText={(t) =>
            `${t.fullName} ${t.phone} ${formatPhoneXxxXxxXxxx(t.phone)} ${t.email ?? ''} ${t.lease?.house ?? ''}`
          }
          columns={[
            {
              id: 'name',
              label: 'Nombre',
              sort: (t) => t.fullName,
              group: (t) => firstLetter(t.fullName),
              keepWhenGrouped: true,
              className: 'w-[32%] max-w-0 max-lg:w-full',
              cell: (t) => (
                <TableIdentity
                  thumb={initials(t.fullName)}
                  title={t.fullName}
                  subtitle={t.currentAddress?.trim()}
                />
              ),
            },
            {
              id: 'lease',
              label: 'Contrato',
              sort: (t) => t.lease && CONTRACT_STATE_LABEL[t.lease.state],
              group: (t) => (t.lease ? CONTRACT_STATE_LABEL[t.lease.state] : 'Sin contrato'),
              cell: (t) =>
                t.lease ? (
                  <TableStatus
                    dot={CONTRACT_STATE_STYLE[t.lease.state].dot}
                    dashed={t.lease.state === 'borrador'}
                  >
                    {CONTRACT_STATE_LABEL[t.lease.state]}
                  </TableStatus>
                ) : (
                  <span className="text-text-muted">Sin contrato</span>
                ),
            },
            {
              id: 'house',
              label: 'Inmueble',
              sort: (t) => t.lease?.house,
              group: (t) => t.lease?.house ?? 'Sin inmueble',
              className: 'w-[18%] max-w-0 truncate',
              columnClassName: 'max-lg:hidden',
              cell: (t) =>
                t.lease ? (
                  <Link
                    href={`/houses/${t.lease.houseId}`}
                    className="rounded hover:text-text-primary hover:underline hover:underline-offset-4"
                  >
                    {t.lease.house}
                  </Link>
                ) : (
                  '—'
                ),
            },
            {
              id: 'phone',
              label: 'Teléfono',
              sort: (t) => t.phone,
              className: 'whitespace-nowrap tabular-nums',
              columnClassName: 'max-lg:hidden',
              cell: (t) => formatPhoneXxxXxxXxxx(t.phone),
            },
            {
              id: 'email',
              label: 'Correo',
              sort: (t) => t.email,
              className: 'w-[22%] max-w-0 truncate',
              columnClassName: 'max-xl:hidden',
              cell: (t) => t.email || '—',
            },
            {
              id: 'contracts',
              label: 'Contratos',
              sort: (t) => t._count.contracts,
              group: (t) => String(t._count.contracts),
              className: 'tabular-nums',
              columnClassName: 'max-xl:hidden',
              cell: (t) => t._count.contracts,
            },
          ]}
          rowActions={(t) => [
            {
              label: 'Ver inmueble',
              icon: Eye,
              onSelect: () => t.lease && router.push(`/houses/${t.lease.houseId}`),
              unavailable: t.lease ? undefined : 'Sin inmueble: no tiene contrato',
            },
            { label: 'Editar', icon: Pencil, onSelect: () => openEdit(t) },
            { label: 'Eliminar', icon: Trash2, destructive: true, onSelect: () => setDeletingId(t.id) },
          ]}
          tableClassName="min-w-[400px]"
          exportName="inquilinos"
          exportColumns={[
            ['Nombre', (t) => t.fullName],
            ['Teléfono', (t) => formatPhoneXxxXxxXxxx(t.phone)],
            ['Correo', (t) => t.email],
            ['Domicilio', (t) => t.currentAddress],
            ['Contrato', (t) => (t.lease ? CONTRACT_STATE_LABEL[t.lease.state] : 'Sin contrato')],
            ['Inmueble', (t) => t.lease?.house],
            ['Contratos', (t) => t._count.contracts],
          ]}
          empty={
            <div className="flex flex-col items-center gap-4">
              Agrega tu primer inquilino para comenzar
              {newButton}
            </div>
          }
        />
      </div>

      <SlideSheet
        open={sheetOpen}
        onClose={closeSheet}
        title={editing ? 'Editar inquilino' : 'Nuevo inquilino'}
        description={editing ? editing.fullName : 'Su nombre aparece en el contrato'}
        footerNote={editing ? undefined : 'Solo nombre y teléfono son obligatorios'}
        width={640}
        footer={
          <>
            <button type="button" onClick={closeSheet} className={cn(controlClass, 'max-md:hidden')}>
              Cancelar
            </button>
            <button
              type="submit"
              form="tenant-form"
              disabled={isPending}
              className="btn-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isPending
                ? 'Guardando…'
                : editing
                  ? 'Guardar cambios'
                  : 'Crear inquilino'}
            </button>
          </>
        }
      >
        <form
          key={editing?.id ?? 'new'}
          id="tenant-form"
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <TenantFormFields
            defaults={
              editing
                ? {
                    ...editing,
                    dateOfBirth: toDateStr(editing.dateOfBirth) ?? '',
                    monthlyIncome: toNum(editing.monthlyIncome),
                  }
                : undefined
            }
            others={tenants
              .filter((t) => t.id !== editing?.id)
              .map((t) => ({ name: t.fullName, phone: t.phone }))}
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
              ¿Eliminar a &ldquo;{deletingTenant?.fullName}&rdquo;?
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
