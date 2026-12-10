'use client'

import { Fragment, useId } from 'react'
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
import { contractPdfHref, openContractPdf } from '@/lib/openContractPdf'
import { cn } from '@/lib/utils'
import type { LeaseActionKind } from './LeaseActionSheet'
import { IconAction, IconActions, type RowAction } from '@/components/desktop/IconAction'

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
  // The property page renders this once per shell.
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="mt-6 md:mt-0 md:overflow-hidden md:rounded-[20px] md:border md:border-border md:bg-surface"
    >
      <div className="flex items-center justify-between gap-3 md:px-5 md:py-3">
        <h2 id={titleId} className="text-[15px] font-medium text-text-primary md:font-semibold">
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
        <p className="mt-2 text-[14px] text-text-secondary md:mt-0 md:px-5 md:pb-5 md:text-[13px]">Este inmueble aún no tiene contratos.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface md:mt-0 md:rounded-none md:border-x-0 md:border-b-0">
          <IconActions>
            {leases.map((lease, i) => (
              <LeaseRow key={lease.id} index={i} lease={lease} onAction={onAction} onEdit={onEdit} />
            ))}
          </IconActions>
        </ul>
      )}
    </section>
  )
}

function LeaseRow({
  index,
  lease,
  onAction,
  onEdit,
}: {
  index: number
  lease: HouseLease
  onAction: (kind: LeaseActionKind, lease: HouseLease) => void
  onEdit: (lease: HouseLease) => void
}) {
  const style = CONTRACT_STATE_STYLE[lease.state]
  const draft = lease.state === 'borrador'
  const unsigned = draft || lease.reopened
  const ended = lease.state === 'terminado'
  const actions: RowAction[] = [
    { label: 'Ver PDF', icon: FileText, onSelect: () => openContractPdf(lease.id) },
    unsigned
      ? { label: 'Editar datos', icon: Pencil, onSelect: () => onEdit(lease) }
      : { label: 'Corregir contrato', icon: PenLine, onSelect: () => onAction('reopen', lease) },
    ...(lease.moveOut
      ? [{ label: ended ? 'Reactivar contrato' : 'Cancelar la salida', icon: RotateCcw, onSelect: () => onAction('undo', lease) }]
      : []),
    ...(draft
      ? [{ label: 'Eliminar borrador', icon: Trash2, destructive: true, onSelect: () => onAction('delete', lease) }]
      : !ended && !lease.moveOut
        ? [{ label: 'Terminar contrato', icon: DoorOpen, destructive: true, onSelect: () => onAction('terminate', lease) }]
        : []),
  ]

  return (
    // Arrives in order on the web property page (.home-enter); still on mobile.
    <li className="enter-row px-4 py-3 md:px-5" style={{ ['--d' as string]: '320ms', ['--i' as string]: index }}>
      <div className="flex items-start gap-3 md:items-center">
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
          {lease.blockedBy ? (
            <p className="mt-1 text-[12.5px] font-medium text-warn">
              Se cruza con el contrato firmado de {lease.blockedBy}: cambia las fechas o elimínalo
            </p>
          ) : null}
          {lease.reopened ? (
            <p className="mt-1 text-[12.5px] font-medium text-warn">En corrección: falta volver a firmarlo</p>
          ) : null}
        </div>
        {/* Web: each action as an icon with its name in a tooltip. */}
        <div className="-mr-1.5 hidden shrink-0 items-center gap-0.5 md:flex">
          {actions.map((a) => (
            <IconAction key={a.label} action={a} subject={`contrato de ${lease.tenant}`} />
          ))}
        </div>
        {/* Phones: one menu, since touch has no hover to name an icon. */}
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Acciones del contrato de ${lease.tenant}`}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-shade/[0.05] hover:text-text-primary md:hidden"
          >
            <MoreHorizontal className="size-4" strokeWidth={2} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[220px]">
            {actions.map((a) => (
              <Fragment key={a.label}>
                {a.destructive ? <DropdownMenuSeparator /> : null}
                <DropdownMenuItem variant={a.destructive ? 'destructive' : 'default'} onClick={a.onSelect}>
                  <a.icon />
                  {a.label}
                </DropdownMenuItem>
              </Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {unsigned && !lease.blockedBy ? (
        <button type="button" onClick={() => onAction('sign', lease)} className="mt-2 inline-flex min-h-9 items-center rounded-lg border border-border px-3 text-[13px] font-medium text-brand-600 transition-colors hover:bg-shade/[0.03]">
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
                  href={`${contractPdfHref(lease.id)}?version=${v.id}`}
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
