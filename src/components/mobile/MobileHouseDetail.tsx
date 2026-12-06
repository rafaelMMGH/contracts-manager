'use client'

import { useEffect, useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  ViewTransition,
  addTransitionType,
  startTransition,
} from 'react'
import {
  ArrowLeft,
  Building2,
  CircleDot,
  MapPinned,
  MoreHorizontal,
  Pencil,
  Trash2,
  RefreshCw,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import HouseImageCarousel from './HouseImageCarousel'
import {
  formatRent,
  PROPERTY_TYPE_LABELS,
} from './housePlaceholders'
import type { MobileHouseDto } from './types'
import { HOUSE_STATUS_LABEL } from '@/lib/contractStates'
import type { HouseLease, MobileHouseFormDefaults } from '@/lib/mobileHouses'
import HouseLeases from '@/components/leases/HouseLeases'
import LeaseActionSheet, {
  type LeaseAction,
  type LeaseActionKind,
} from '@/components/leases/LeaseActionSheet'
import OutsideChiapasNotice from '@/components/leases/OutsideChiapasNotice'
import type { ContractFormDefaults } from '@/app/(dashboard)/contracts/ContractFormFields'
import { deleteHouse, updateHouse } from '@/app/(dashboard)/houses/actions'
import { createDraft, saveLeaseTerms } from '@/app/(dashboard)/contracts/actions'
import ContractFormFields from '@/app/(dashboard)/contracts/ContractFormFields'
import { notify } from '@/lib/toast'
import SlideSheet from '@/components/SlideSheet'
import HouseFormFields from '@/app/(dashboard)/houses/HouseFormFields'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

type OwnerOption = {
  id: string
  name: string
}

type TenantOption = {
  id: string
  fullName: string
}

type MobileHouseDetailProps = {
  house: MobileHouseDto
  owners: OwnerOption[]
  tenants: TenantOption[]
  formDefaults: MobileHouseFormDefaults
  leases: HouseLease[]
  /** Lease to edit on arrival (reopened from the home queue). */
  initialEditId?: string
  /** Opens a contract sheet on arrival (from `?contrato=nuevo|renovar` links, e.g. the home queue). */
  initialContractSheet?: ContractSheet
  /**
   * Prefill for "Renovar": the current contract's terms, starting right after it.
   * Renewing creates a new contract; the old one stays as history.
   */
  renewDefaults?: ContractFormDefaults | null
}

type ContractSheet = 'create' | 'renew' | { edit: string } | null

const ctaButtonClassName = cn(
  'relative z-[1] inline-flex shrink-0 items-center justify-center rounded-full liquid-glass-brand px-6 py-3.5',
  'text-[15px] font-semibold text-white',
  'shadow-[0_8px_20px_rgb(var(--tint)/0.32)]',
  'transition-all duration-150 hover:brightness-105 active:scale-[0.98]',
  // Web shell: flat brand-600 button, no glass or glow (DESIGN.md › Web shell).
  'md:rounded-lg md:px-4 md:py-2 md:text-[13.5px] md:font-medium md:shadow-none md:[background:rgb(var(--brand-600))] md:hover:[background:rgb(var(--brand-700))] md:hover:brightness-100'
)

export default function MobileHouseDetail({
  house,
  owners,
  tenants,
  formDefaults,
  leases,
  initialEditId,
  initialContractSheet = null,
  renewDefaults = null,
}: MobileHouseDetailProps) {
  const router = useRouter()
  const [expanded, setExpanded] = useState(false)
  const [confirmDeleteHouse, setConfirmDeleteHouse] = useState(false)
  const [leaseAction, setLeaseAction] = useState<LeaseAction | null>(null)
  const [editHouseOpen, setEditHouseOpen] = useState(false)
  const [contractSheet, setContractSheet] = useState<ContractSheet>(
    initialEditId ? { edit: initialEditId } : initialContractSheet
  )
  const editing =
    contractSheet && typeof contractSheet === 'object'
      ? (leases.find((l) => l.id === contractSheet.edit) ?? null)
      : null

  function openLeaseAction(kind: LeaseActionKind, lease: HouseLease) {
    setLeaseAction({
      kind,
      lease: {
        id: lease.id,
        tenant: lease.tenant,
        house: house.title,
        startDate: lease.startDate,
        reopenedSigningDate: lease.reopened ? lease.signingDate : null,
      },
    })
  }

  // Drop ?contrato= / ?corregir= once the sheet is open so a reload doesn't reopen it.
  // Through the router: router.refresh() would otherwise restore the old URL.
  useEffect(() => {
    if (!initialContractSheet && !initialEditId) return
    router.replace(`/houses/${house.id}`, { scroll: false })
  }, [initialContractSheet, initialEditId, router, house.id])
  const [isPending, startDeleteTransition] = useTransition()
  const [isSaving, startSaveTransition] = useTransition()
  const [canSubmitHouse, setCanSubmitHouse] = useState(true)
  const [isContractPending, startContractTransition] = useTransition()

  const stats = [
    {
      label: 'Tipo',
      value: PROPERTY_TYPE_LABELS[house.propertyType],
      icon: Building2,
    },
    {
      label: 'Estado',
      value: HOUSE_STATUS_LABEL[house.houseStatus],
      icon: CircleDot,
    },
    {
      label: 'Ciudad',
      value: house.city,
      icon: MapPinned,
    },
  ]

  const canDeleteHouseAction = house.houseStatus !== 'RENTED' && !house.hasContract

  function handleBack() {
    startTransition(() => {
      addTransitionType('nav-back')
      router.push('/')
    })
  }

  function handleDeleteHouse() {
    startDeleteTransition(async () => {
      const result = await deleteHouse(house.id)
      if (!result.ok) {
        if (result.code === 'RENTED') {
          notify.error('No se puede eliminar: el inmueble está rentado')
        } else if (result.code === 'HAS_CONTRACTS') {
          notify.error(
            'No se puede eliminar: el inmueble tiene contratos'
          )
        } else {
          notify.saveError()
        }
        setConfirmDeleteHouse(false)
        return
      }
      setConfirmDeleteHouse(false)
      notify.deleted('Inmueble')
      startTransition(() => {
        addTransitionType('nav-back')
        router.push('/')
      })
    })
  }

  function handleHouseSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startSaveTransition(async () => {
      try {
        await updateHouse(house.id, fd)
        notify.updated('Inmueble')
        setEditHouseOpen(false)
        router.refresh()
      } catch {
        notify.saveError()
      }
    })
  }

  function handleContractSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startContractTransition(async () => {
      try {
        const result = editing ? await saveLeaseTerms(editing.id, fd) : await createDraft(fd)
        if (!result.ok) {
          notify.error(result.error)
          return
        }
        if (editing?.reopened) openLeaseAction('sign', editing)
        else if (editing) notify.updated('Borrador')
        else
          toast.success('Borrador guardado', {
            description: 'Imprime el PDF y, ya firmado, márcalo como firmado.',
            action: { label: 'Ver PDF', onClick: () => router.push(`/contracts/${result.id}/pdf`) },
            duration: 10000,
          })
        setContractSheet(null)
        router.refresh()
      } catch {
        notify.saveError()
      }
    })
  }

  function renderCtaBar() {
    if (house.houseStatus === 'MAINTENANCE') return null

    let action: ReactNode = null

    const drafts = leases.filter((l) => l.state === 'borrador')
    if (drafts.length === 1 && (house.contractState === null || house.contractState === 'sinRenovar')) {
      action = (
        <button
          type="button"
          onClick={() => openLeaseAction('sign', drafts[0])}
          className={ctaButtonClassName}
        >
          Marcar como firmado
        </button>
      )
    } else if (house.contractState === 'sinRenovar' && renewDefaults) {
      action = (
        <button
          type="button"
          onClick={() => setContractSheet('renew')}
          className={ctaButtonClassName}
        >
          Renovar contrato
        </button>
      )
    } else if (house.houseStatus === 'RENTED' && house.contractId) {
      action = (
        <a
          href={`/contracts/${house.contractId}/pdf`}
          target="_blank"
          rel="noopener noreferrer"
          className={ctaButtonClassName}
        >
          Ver contrato
        </a>
      )
    } else if (house.houseStatus === 'AVAILABLE') {
      action = (
        <button
          type="button"
          onClick={() => setContractSheet('create')}
          className={ctaButtonClassName}
        >
          Crear contrato
        </button>
      )
    }

    if (!action && house.rentMxn == null) return null

    return (
      <div className="property-detail-cta-bar">
        <div className="relative z-[1] min-w-0 flex-1">
          {house.rentMxn != null ? (
            <p className="tabular text-[22px] font-semibold leading-none tracking-tight text-brand-600">
              {formatRent(house.rentMxn)}
              <span className="ml-1 text-[12px] font-medium text-text-muted">
                / mes
              </span>
            </p>
          ) : (
            <p className="text-[13px] font-medium text-text-muted">
              Sin renta activa
            </p>
          )}
        </div>
        {action}
      </div>
    )
  }

  const showCtaBar =
    house.houseStatus !== 'MAINTENANCE' &&
    (house.rentMxn != null ||
      house.houseStatus === 'AVAILABLE' ||
      house.houseStatus === 'RESERVED' ||
      (house.houseStatus === 'RENTED' && Boolean(house.contractId)))

  return (
    <>
      <div className="relative -mx-4 -mt-4 flex flex-col">
      <div className="property-detail-media relative">
        <HouseImageCarousel
          images={house.images?.length ? house.images : [house.image]}
          alt={house.title}
          badgeStatus={house.badgeStatus}
          expiresInDays={house.expiresInDays}
          fullBleed
          priority
        />

        <div
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between px-4',
            'pt-[calc(0.75rem+env(safe-area-inset-top,0px))]'
          )}
        >
          <button
            type="button"
            onClick={handleBack}
            className="pointer-events-auto liquid-glass flex size-11 items-center justify-center rounded-full text-text-primary transition-transform active:scale-[0.96]"
            aria-label="Volver"
          >
            <ArrowLeft className="size-5" strokeWidth={2} />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger
              className="pointer-events-auto liquid-glass flex size-11 items-center justify-center rounded-full text-text-primary transition-transform outline-none active:scale-[0.96]"
              aria-label="Acciones"
            >
              <MoreHorizontal className="size-5" strokeWidth={1.75} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8}>
              <DropdownMenuItem onClick={() => setEditHouseOpen(true)}>
                <Pencil strokeWidth={1.75} />
                Editar inmueble
              </DropdownMenuItem>
              {canDeleteHouseAction ? (
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setConfirmDeleteHouse(true)}
                >
                  <Trash2 strokeWidth={1.75} />
                  Eliminar inmueble
                </DropdownMenuItem>
              ) : null}
              {renewDefaults ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setContractSheet('renew')}>
                    <RefreshCw strokeWidth={1.75} />
                    Renovar contrato
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      </div>

      <ViewTransition
        name={`house-body-${house.id}`}
        share="morph"
        enter={{
          'nav-forward': 'sheet-up',
          'nav-back': 'none',
          default: 'none',
        }}
        exit={{
          'nav-forward': 'none',
          'nav-back': 'sheet-down',
          default: 'none',
        }}
        default="none"
      >
        <div
          className={cn(
            'property-detail-sheet liquid-glass-tile relative z-10 -mx-4 -mt-10 -mb-28 flex min-h-0 flex-1 flex-col',
            'rounded-t-[32px] px-5 pt-6',
            showCtaBar
              ? 'pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))]'
              : 'pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]'
          )}
        >
          <h1 className="text-[24px] font-semibold tracking-tight text-text-primary text-balance">
            {house.title}
          </h1>
          <p className="mt-1.5 text-[13px] leading-snug text-text-muted">
            {house.address}, {house.city}
          </p>

          <div className="-mx-2.5 mt-5 grid grid-cols-3 gap-1.5">
            {stats.map(({ label, value, icon: Icon }) => (
              <div
                key={label}
                className="liquid-glass min-w-0 rounded-[24px] px-3 py-6"
              >
                <Icon
                  className="size-5 text-brand-500"
                  strokeWidth={1.75}
                  aria-hidden
                />
                <p className="mt-4 truncate text-[15px] font-normal leading-tight tracking-tight text-text-primary">
                  {value}
                </p>
                <p className="mt-1.5 text-[12px] font-normal leading-none text-text-muted">
                  {label}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-6">
            <h2 className="text-[15px] font-medium text-text-primary">
              Descripción
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-text-secondary">
              {expanded || house.description.length <= 110 ? (
                house.description
              ) : (
                <>
                  {house.description.slice(0, 110).trimEnd()}…{' '}
                  <button
                    type="button"
                    onClick={() => setExpanded(true)}
                    className="inline font-medium text-brand-600"
                  >
                    Leer más
                  </button>
                </>
              )}
            </p>
            {expanded && house.description.length > 110 ? (
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="mt-1 text-[14px] font-medium text-brand-600"
              >
                Leer menos
              </button>
            ) : null}
          </div>

          <HouseLeases
            leases={leases}
            onAction={openLeaseAction}
            onEdit={(lease) => setContractSheet({ edit: lease.id })}
            onCreate={() => setContractSheet('create')}
          />
        </div>
      </ViewTransition>

      {renderCtaBar()}

      <SlideSheet
        open={editHouseOpen}
        onClose={() => setEditHouseOpen(false)}
        title="Editar inmueble"
        width={480}
        footer={
          <button
            type="submit"
            form="mobile-house-edit-form"
            disabled={isSaving || !canSubmitHouse}
            className="btn-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isSaving ? 'Guardando…' : 'Actualizar'}
          </button>
        }
      >
        <form
          id="mobile-house-edit-form"
          onSubmit={handleHouseSubmit}
          className="space-y-4"
        >
          <HouseFormFields
            owners={owners}
            defaults={formDefaults}
            showStatus
            hasContract={house.hasContract}
            onCanSubmitChange={setCanSubmitHouse}
          />
        </form>
      </SlideSheet>

      <SlideSheet
        // An edit needs its lease: without one, saving would create a new draft.
        open={typeof contractSheet === 'object' ? editing !== null : true}
        onClose={() => setContractSheet(null)}
        title={
          editing
            ? 'Editar contrato'
            : contractSheet === 'renew'
              ? 'Renovar contrato'
              : 'Nuevo contrato'
        }
        width={500}
        footer={
          <button
            type="submit"
            form="mobile-house-contract-form"
            disabled={isContractPending}
            className="btn-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isContractPending
              ? 'Guardando…'
              : editing
                ? 'Guardar cambios'
                : 'Guardar borrador'}
          </button>
        }
      >
        <form
          key={
            editing ? `edit-${editing.id}` : contractSheet === 'renew' ? `renew-${house.contractId}` : 'new'
          }
          id="mobile-house-contract-form"
          onSubmit={handleContractSubmit}
          className="space-y-4"
        >
          <OutsideChiapasNotice state={formDefaults.state} />
          <ContractFormFields
            lockedHouseId={house.id}
            houses={[{ id: house.id, label: house.title }]}
            tenants={tenants}
            defaults={
              editing
                ? editing.defaults
                : contractSheet === 'renew' && renewDefaults
                  ? renewDefaults
                  : undefined
            }
          />
        </form>
      </SlideSheet>

      <AlertDialog
        open={confirmDeleteHouse}
        onOpenChange={setConfirmDeleteHouse}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              ¿Eliminar “{house.title}”?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteHouse}
              disabled={isPending}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {isPending ? 'Eliminando…' : 'Eliminar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <LeaseActionSheet
        action={leaseAction}
        onClose={() => setLeaseAction(null)}
        onDone={({ kind, lease }) => {
          if (kind === 'reopen') setContractSheet({ edit: lease.id })
        }}
      />
    </>
  )
}
