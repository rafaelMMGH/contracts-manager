'use client'

import { useRouter } from 'next/navigation'
import { FileText, MoreHorizontal, Pencil, Plus, RotateCcw, Trash2, DoorOpen, PenLine } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { CONTRACT_STATE_LABEL, CONTRACT_STATE_STYLE } from '@/lib/contractStates'
import type { HouseLease } from '@/lib/mobileHouses'
import { cn } from '@/lib/utils'
import type { LeaseActionKind } from './LeaseActionSheet'

const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2, minimumFractionDigits: 0 })
const dateFormat = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const day = (value: string) => dateFormat.format(new Date(value))

/** Property page: every lease of the property, with what can be done to each one. */
export default function HouseLeases({
  leases,
  onAction,
  onEdit,
  onCreate,
}: {
  leases: HouseLease[]
  onAction: (kind: LeaseActionKind, lease: HouseLease) => void
  onEdit: (lease: HouseLease) => void
  onCreate: () => void
}) {
  return (
    <section aria-labelledby="contratos-title" className="mt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="contratos-title" className="text-[15px] font-medium text-text-primary">
          Contratos
        </h2>
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex min-h-9 items-center gap-1 rounded-md px-1 text-[13px] font-medium text-brand-600 hover:underline hover:underline-offset-4"
        >
          <Plus className="size-4" strokeWidth={2} aria-hidden />
          Nuevo borrador
        </button>
      </div>
      {leases.length === 0 ? (
        <p className="mt-2 text-[14px] text-text-secondary">Este inmueble aún no tiene contratos.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white md:rounded-xl">
          {leases.map((lease) => (
            <LeaseRow key={lease.id} lease={lease} onAction={onAction} onEdit={onEdit} />
          ))}
        </ul>
      )}
    </section>
  )
}

function LeaseRow({
  lease,
  onAction,
  onEdit,
}: {
  lease: HouseLease
  onAction: (kind: LeaseActionKind, lease: HouseLease) => void
  onEdit: (lease: HouseLease) => void
}) {
  const router = useRouter()
  const style = CONTRACT_STATE_STYLE[lease.state]
  const draft = lease.state === 'borrador'
  const unsigned = draft || lease.reopened
  const ended = lease.state === 'terminado'

  return (
    <li className="px-4 py-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-medium text-text-primary">
            <span className="truncate">{lease.tenant}</span>
            <span className={cn('inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[12px] font-medium', style.chip)}>
              <span className={cn('size-1.5 rounded-full', style.dot)} aria-hidden />
              {CONTRACT_STATE_LABEL[lease.state]}
            </span>
          </p>
          <p className="mt-1 text-[12.5px] text-text-muted tabular-nums">
            {day(lease.startDate)} a {day(lease.endDate)} · {money.format(lease.rent)}/mes
          </p>
          {lease.moveOut ? (
            <p className="mt-1 text-[12.5px] text-text-secondary">
              {lease.moveOut <= lease.startDate
                ? 'Cancelado antes de empezar'
                : `${ended ? 'Salió' : 'Sale'} el ${day(lease.moveOut)}`}
              {lease.moveOutReason ? `: ${lease.moveOutReason}` : ''}
            </p>
          ) : null}
          {lease.reopened ? (
            <p className="mt-1 text-[12.5px] font-medium text-warn">En corrección: falta volver a firmarlo</p>
          ) : null}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Acciones del contrato de ${lease.tenant}`}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-black/[0.05] hover:text-text-primary"
          >
            <MoreHorizontal className="size-4" strokeWidth={2} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[220px]">
            <DropdownMenuItem onClick={() => router.push(`/contracts/${lease.id}/pdf`)}>
              <FileText />
              Ver PDF
            </DropdownMenuItem>
            {unsigned ? (
              <DropdownMenuItem onClick={() => onEdit(lease)}>
                <Pencil />
                Editar datos
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => onAction('reopen', lease)}>
                <PenLine />
                Corregir contrato
              </DropdownMenuItem>
            )}
            {lease.moveOut ? (
              <DropdownMenuItem onClick={() => onAction('undo', lease)}>
                <RotateCcw />
                {ended ? 'Reactivar contrato' : 'Cancelar la salida'}
              </DropdownMenuItem>
            ) : null}
            {draft ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => onAction('delete', lease)}>
                  <Trash2 />
                  Eliminar borrador
                </DropdownMenuItem>
              </>
            ) : !ended && !lease.moveOut ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => onAction('terminate', lease)}>
                  <DoorOpen />
                  Terminar contrato
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {unsigned ? (
        <button type="button" onClick={() => onAction('sign', lease)} className="mt-2 inline-flex min-h-9 items-center rounded-lg border border-border px-3 text-[13px] font-medium text-brand-600 transition-colors hover:bg-black/[0.03]">
          Marcar como firmado
        </button>
      ) : null}

      {lease.versions.length > 0 ? (
        <details className="mt-2 text-[12.5px] text-text-secondary">
          <summary className="cursor-pointer py-1">
            {lease.versions.length === 1 ? '1 PDF anterior' : `${lease.versions.length} PDF anteriores`}
          </summary>
          <ul className="mt-1 space-y-1.5">
            {lease.versions.map((v) => (
              <li key={v.id}>
                <a
                  href={`/api/contracts/${lease.id}/pdf?version=${v.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-brand-600 hover:underline hover:underline-offset-4"
                >
                  Firmado el {day(v.signedOn)}
                </a>
                {v.reason ? ` · Se corrigió: ${v.reason}` : ''}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </li>
  )
}
