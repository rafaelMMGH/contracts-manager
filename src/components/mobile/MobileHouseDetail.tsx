'use client'

import { useEffect, useMemo, useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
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
import { contractPdfHref } from '@/lib/openContractPdf'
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
import ContractSheet, { type ContractSheetState } from '@/components/desktop/ContractSheet'
import HouseOverview from '@/components/desktop/HouseOverview'
import type { ContractFormDefaults } from '@/app/(dashboard)/contracts/ContractFormFields'
import { deleteHouse, updateHouse } from '@/app/(dashboard)/houses/actions'
import { notify } from '@/lib/toast'
import SlideSheet from '@/components/SlideSheet'
import HouseFormFields, { houseFormNote } from '@/app/(dashboard)/houses/HouseFormFields'
import { controlClass } from '@/components/desktop/TablePage'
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
  initialContractSheet?: OpenContract
  /**
   * Prefill for "Renovar": the current contract's terms, starting right after it.
   * Renewing creates a new contract; the old one stays as history.
   */
  renewDefaults?: ContractFormDefaults | null
}

type OpenContract = 'create' | 'renew' | { edit: string } | null

const ctaButtonClassName = cn(
  'relative z-[1] inline-flex shrink-0 items-center justify-center rounded-full liquid-glass-brand px-6 py-3.5',
  'text-[15px] font-semibold text-white',
  'shadow-[0_8px_20px_rgb(var(--tint)/0.32)]',
  'transition-all duration-150 hover:brightness-105 active:scale-[0.98]'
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
  const [contractSheet, setContractSheet] = useState<OpenContract>(
    initialEditId ? { edit: initialEditId } : initialContractSheet
  )
  const editing =
    contractSheet && typeof contractSheet === 'object'
      ? (leases.find((l) => l.id === contractSheet.edit) ?? null)
      : null

  // An edit needs its lease: without one, saving would create a new draft.
  const contractState = useMemo((): ContractSheetState => {
    if (!contractSheet || (typeof contractSheet === 'object' && !editing)) return null
    const renewing = contractSheet === 'renew'
    return {
      mode: editing ? 'edit' : renewing ? 'renew' : 'create',
      contract: {
        houseId: house.id,
        houseLabel: house.title,
        houseState: formDefaults.state,
        tenantName: editing?.tenant ?? (renewing ? house.contractTenantName : null),
        contractId: editing?.id ?? (renewing ? house.contractId : null),
        edit: editing?.defaults ?? null,
        renew: renewing ? renewDefaults : null,
      },
    }
  }, [contractSheet, editing, house, formDefaults.state, renewDefaults])

  function openLeaseAction(kind: LeaseActionKind, lease: HouseLease) {
    setLeaseAction({
      kind,
      lease: {
        id: lease.id,
        tenant: lease.tenant,
        house: house.title,
        startDate: lease.startDate,
        reopenedSigningDate: lease.reopened ? lease.signingDate : null,
        replaces: kind === 'sign' ? lease.replaces : undefined,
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

  /** The next step for this property, as one button. */
  function mainAction(className: string): ReactNode {
    if (house.houseStatus === 'MAINTENANCE') return null

    const drafts = leases.filter((l) => l.state === 'borrador' && !l.blockedBy)
    if (drafts.length === 1 && (house.contractState === null || house.contractState === 'sinRenovar')) {
      return (
        <button
          type="button"
          onClick={() => openLeaseAction('sign', drafts[0])}
          className={className}
        >
          Marcar como firmado
        </button>
      )
    } else if (house.contractState === 'sinRenovar' && renewDefaults) {
      return (
        <button
          type="button"
          onClick={() => setContractSheet('renew')}
          className={className}
        >
          Renovar contrato
        </button>
      )
    } else if (house.houseStatus === 'RENTED' && house.contractId) {
      return (
        <a
          href={contractPdfHref(house.contractId)}
          target="_blank"
          rel="noopener noreferrer"
          className={className}
        >
          Ver contrato
        </a>
      )
    } else if (house.houseStatus === 'AVAILABLE') {
      return (
        <button
          type="button"
          onClick={() => setContractSheet('create')}
          className={className}
        >
          Crear contrato
        </button>
      )
    }

    return null
  }

  function renderCtaBar() {
    if (house.houseStatus === 'MAINTENANCE') return null
    const action = mainAction(ctaButtonClassName)
    if (!action && house.rentMxn == null) return null

    return (
      <div className="property-detail-cta-bar md:hidden">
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

  const leaseList = (
    <HouseLeases
      leases={leases}
      onAction={openLeaseAction}
      onEdit={(lease) => setContractSheet({ edit: lease.id })}
      onCreate={() => setContractSheet('create')}
    />
  )

  return (
    <>
      <div className="max-md:hidden">
        <HouseOverview
          house={house}
          details={formDefaults}
          ownerName={owners.find((o) => o.id === formDefaults.ownerId)?.name ?? ''}
          lease={leases.find((l) => l.id === house.contractId) ?? null}
          action={mainAction('btn-primary shrink-0')}
          onEdit={() => setEditHouseOpen(true)}
          onRenew={renewDefaults ? () => setContractSheet('renew') : undefined}
          onDelete={canDeleteHouseAction ? () => setConfirmDeleteHouse(true) : undefined}
        >
          {leaseList}
        </HouseOverview>
      </div>

      <div className="relative -mx-4 -mt-4 flex flex-col md:hidden">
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
            'property-detail-sheet liquid-glass-tile md:hidden relative z-10 -mx-4 -mt-10 -mb-28 flex min-h-0 flex-1 flex-col',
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

          {leaseList}
        </div>
      </ViewTransition>

      {renderCtaBar()}

      <SlideSheet
        open={editHouseOpen}
        onClose={() => setEditHouseOpen(false)}
        title="Editar inmueble"
        description={house.title}
        footerNote={houseFormNote(canSubmitHouse, false)}
        width={640}
        footer={
          <>
            <button type="button" onClick={() => setEditHouseOpen(false)} className={cn(controlClass, 'max-md:hidden')}>
              Cancelar
            </button>
            <button
              type="submit"
              form="mobile-house-edit-form"
              disabled={isSaving || !canSubmitHouse}
              className="btn-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSaving ? 'Guardando…' : 'Actualizar'}
            </button>
          </>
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

      <ContractSheet
        state={contractState}
        tenants={tenants}
        onClose={() => setContractSheet(null)}
        onEdited={() => {
          if (editing?.reopened) openLeaseAction('sign', editing)
          else notify.updated('Borrador')
        }}
      />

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
              className="bg-crit text-white hover:bg-[#991B1B]"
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
