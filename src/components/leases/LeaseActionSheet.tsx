'use client'

import { useId, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { FormField, InitialsTile } from '@/components/SheetForm'
import SlideSheet from '@/components/SlideSheet'
import { controlClass } from '@/components/desktop/TablePage'
import {
  deleteDraft,
  reopenContract,
  signContract,
  terminateContract,
  undoTermination,
} from '@/app/(dashboard)/contracts/actions'
import { leaseToday } from '@/lib/leaseRules'
import { openContractPdf } from '@/lib/openContractPdf'
import { notify } from '@/lib/toast'
import { cn } from '@/lib/utils'

/** The lease an action is about. Dates are YYYY-MM-DD. */
export type LeaseTarget = {
  id: string
  tenant: string
  house: string
  startDate: string
  /** Signed, unlocked for a correction: signing again keeps this date by default. */
  reopenedSigningDate?: string | null
  /** When signing: drafts of the property that clash with this lease and could never be signed after it. */
  replaces?: { id: string; label: string }[]
}

export type LeaseActionKind = 'sign' | 'terminate' | 'undo' | 'reopen' | 'delete'
export type LeaseAction = { kind: LeaseActionKind; lease: LeaseTarget }

const COPY: Record<LeaseActionKind, { title: string; submit: string; pending: string }> = {
  sign: { title: 'Marcar como firmado', submit: 'Marcar como firmado', pending: 'Guardando el PDF…' },
  terminate: { title: 'Terminar contrato', submit: 'Terminar contrato', pending: 'Terminando…' },
  undo: { title: 'Deshacer la salida', submit: 'Reactivar contrato', pending: 'Reactivando…' },
  reopen: { title: 'Corregir contrato', submit: 'Abrir para corregir', pending: 'Abriendo…' },
  delete: { title: 'Eliminar borrador', submit: 'Eliminar borrador', pending: 'Eliminando…' },
}

const REASONS = ['Fin del plazo, no renovó', 'Salida anticipada', 'Falta de pago', 'Acuerdo entre las partes']

const todayStr = () => leaseToday().toISOString().slice(0, 10)

/** Sign, end, correct or delete a lease. Shared by the home queue and the property page. */
export default function LeaseActionSheet({
  action,
  onClose,
  onDone,
}: {
  action: LeaseAction | null
  onClose: () => void
  /** Runs after a successful change, e.g. to open the form once a lease is reopened. */
  onDone?: (action: LeaseAction) => void
}) {
  const formId = useId()
  // Keeps the content in place while the sheet slides out.
  const [last, setLast] = useState(action)
  if (action && action !== last) setLast(action)
  const shown = action ?? last

  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!action) return
    const { kind, lease } = action
    const fd = new FormData(e.currentTarget)
    const value = (name: string) => String(fd.get(name) ?? '')

    startTransition(async () => {
      try {
        const result =
          kind === 'sign'
            ? await signContract(
                lease.id,
                value('date'),
                fd.get('discard') ? (lease.replaces ?? []).map((d) => d.id) : []
              )
            : kind === 'terminate'
              ? await terminateContract(lease.id, value('date') || todayStr(), value('reason'))
              : kind === 'undo'
                ? await undoTermination(lease.id)
              : kind === 'reopen'
                ? await reopenContract(lease.id, value('reason'))
                : await deleteDraft(lease.id)
        if (!result.ok) {
          notify.error(result.error)
          return
        }
        if (kind === 'sign')
          toast.success(`Contrato de ${lease.tenant} firmado`, {
            description: `El PDF quedó guardado.${
              result.discarded
                ? result.discarded === 1
                  ? ' Se eliminó 1 borrador.'
                  : ` Se eliminaron ${result.discarded} borradores.`
                : ''
            }`,
            action: { label: 'Ver PDF', onClick: () => openContractPdf(lease.id) },
          })
        if (kind === 'terminate')
          toast.success(
            lease.startDate <= todayStr() && value('date') > todayStr()
              ? `Salida de ${lease.tenant} registrada`
              : `Contrato de ${lease.tenant} terminado`, {
            action: {
              label: 'Deshacer',
              onClick: () =>
                void undoTermination(lease.id).then((undo) => {
                  if (!undo.ok) notify.error(undo.error)
                  router.refresh()
                }),
            },
          })
        if (kind === 'undo') toast.success(`Contrato de ${lease.tenant} reactivado`)
        if (kind === 'delete') toast.success('Borrador eliminado')
        onClose()
        onDone?.(action)
        router.refresh()
      } catch {
        notify.saveError()
      }
    })
  }

  const kind = shown?.kind ?? 'sign'
  const lease = shown?.lease
  const copy = COPY[kind]
  const notStarted = lease ? lease.startDate > todayStr() : false
  const danger = kind === 'terminate' || kind === 'delete'

  return (
    <SlideSheet
      open={action !== null}
      onClose={onClose}
      title={copy.title}
      description={lease ? `${lease.tenant} · ${lease.house}` : undefined}
      width={520}
      footer={
        <>
          <button type="button" onClick={onClose} className={cn(controlClass, 'max-md:hidden')}>
            Cancelar
          </button>
          <button
            type="submit"
            form={formId}
            disabled={pending}
            className={cn(
              'btn-primary disabled:cursor-not-allowed disabled:opacity-50',
              danger && '![background:rgb(var(--crit))] hover:![background:rgb(var(--crit)/0.85)]'
            )}
          >
            {pending ? copy.pending : copy.submit}
          </button>
        </>
      }
    >
      {lease ? (
        <form key={`${kind}-${lease.id}`} id={formId} onSubmit={onSubmit} className="space-y-4">
          <p className="text-[14px] font-medium text-text-primary md:hidden">
            {lease.tenant} · {lease.house}
          </p>
          {kind === 'sign' || kind === 'terminate' || kind === 'reopen' ? (
            <div className="flex items-start gap-3">
              <InitialsTile name={lease.tenant} />
              <div className="min-w-0 flex-1 space-y-4">
                {kind === 'sign' ? (
                  <FormField label="Fecha de firma" required hint="La fecha que quedó en el papel">
                    <input
                      type="date"
                      name="date"
                      required
                      max={todayStr()}
                      defaultValue={lease.reopenedSigningDate ?? todayStr()}
                      className="field-input"
                    />
                  </FormField>
                ) : null}
                {kind === 'terminate' && !notStarted ? (
                  <FormField label="Fecha de salida" required hint="El inmueble queda libre desde ese día">
                    <input
                      type="date"
                      name="date"
                      required
                      min={lease.startDate}
                      defaultValue={todayStr()}
                      className="field-input"
                    />
                  </FormField>
                ) : null}
                {kind !== 'sign' ? (
                  <FormField label="Motivo" required>
                    <input
                      type="text"
                      name="reason"
                      required
                      maxLength={200}
                      list={kind === 'terminate' ? `${formId}-reasons` : undefined}
                      placeholder={kind === 'terminate' ? 'Elige o escribe el motivo' : 'Ej. La renta estaba mal escrita'}
                      className="field-input"
                    />
                  </FormField>
                ) : null}
              </div>
            </div>
          ) : null}
          {kind === 'sign' && lease.replaces?.length ? (
            <label className="flex cursor-pointer items-start gap-3 border-t border-border pt-4">
              <input
                type="checkbox"
                name="discard"
                defaultChecked
                className="mt-0.5 size-4 shrink-0 cursor-pointer rounded accent-brand-600"
              />
              <span className="min-w-0 text-[13px] leading-snug">
                <span className="block font-medium text-text-primary">
                  {lease.replaces.length === 1
                    ? 'Eliminar 1 borrador que ya no se podrá firmar'
                    : `Eliminar ${lease.replaces.length} borradores que ya no se podrán firmar`}
                </span>
                <span className="mt-0.5 block text-text-secondary">
                  Sus fechas se cruzan con este contrato. Desmárcalo para conservarlos y cambiarles las fechas.
                </span>
                <span className="mt-1.5 block space-y-0.5 tabular-nums text-text-muted">
                  {lease.replaces.map((d) => (
                    <span key={d.id} className="block truncate">
                      {d.label}
                    </span>
                  ))}
                </span>
              </span>
            </label>
          ) : null}
          <datalist id={`${formId}-reasons`}>
            {REASONS.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
          <p className="rounded-xl bg-shade/[0.035] p-4 text-[13px] leading-relaxed text-text-secondary">
            {kind === 'sign'
              ? lease.reopenedSigningDate
                ? 'Se guarda el PDF corregido y el contrato se bloquea otra vez. El PDF anterior queda en el historial.'
                : 'Hazlo cuando ya esté firmado en papel. Se guarda el PDF, el contrato se bloquea y empieza a contar en tu cartera.'
              : kind === 'terminate'
                ? notStarted
                  ? 'Este contrato aún no empieza: se cancela y queda en el historial.'
                  : 'El contrato queda en el historial. Puedes registrar la salida con anticipación.'
                : kind === 'undo'
                  ? 'El contrato vuelve a contar como antes. Se borran la fecha de salida y el motivo.'
                : kind === 'reopen'
                  ? 'Podrás cambiar los datos y tendrás que marcarlo como firmado otra vez. El PDF actual queda en el historial.'
                  : 'Nunca se firmó, así que se borra por completo. No se puede deshacer.'}
          </p>
        </form>
      ) : null}
    </SlideSheet>
  )
}
