'use client'

import { useId, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import SlideSheet from '@/components/SlideSheet'
import {
  deleteDraft,
  reopenContract,
  signContract,
  terminateContract,
  undoTermination,
} from '@/app/(dashboard)/contracts/actions'
import { leaseToday } from '@/lib/leaseRules'
import { notify } from '@/lib/toast'

/** The lease an action is about. Dates are YYYY-MM-DD. */
export type LeaseTarget = {
  id: string
  tenant: string
  house: string
  startDate: string
  /** Signed, unlocked for a correction: signing again keeps this date by default. */
  reopenedSigningDate?: string | null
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
            ? await signContract(lease.id, value('date'))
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
            description: 'El PDF quedó guardado.',
            action: { label: 'Ver PDF', onClick: () => router.push(`/contracts/${lease.id}/pdf`) },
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
      width={440}
      footer={
        <button
          type="submit"
          form={formId}
          disabled={pending}
          className={
            danger
              ? 'inline-flex h-9 items-center rounded-lg bg-crit px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#991B1B] disabled:opacity-50'
              : 'btn-primary disabled:cursor-not-allowed disabled:opacity-50'
          }
        >
          {pending ? copy.pending : copy.submit}
        </button>
      }
    >
      {lease ? (
        <form key={`${kind}-${lease.id}`} id={formId} onSubmit={onSubmit} className="space-y-4">
          <p className="text-[14px] font-medium text-text-primary">
            {lease.tenant} · {lease.house}
          </p>
          <p className="text-[13px] leading-relaxed text-text-secondary">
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

          {kind === 'sign' ? (
            <Field label="Fecha de firma" hint="La fecha que quedó en el papel.">
              <input
                type="date"
                name="date"
                required
                max={todayStr()}
                defaultValue={lease.reopenedSigningDate ?? todayStr()}
                className="field-input"
              />
            </Field>
          ) : null}
          {kind === 'terminate' && !notStarted ? (
            <Field label="Fecha de salida" hint="El inmueble queda libre desde ese día.">
              <input
                type="date"
                name="date"
                required
                min={lease.startDate}
                defaultValue={todayStr()}
                className="field-input"
              />
            </Field>
          ) : null}
          {kind === 'terminate' || kind === 'reopen' ? (
            <Field label="Motivo">
              <input
                type="text"
                name="reason"
                required
                maxLength={200}
                list={kind === 'terminate' ? `${formId}-reasons` : undefined}
                placeholder={kind === 'terminate' ? 'Elige o escribe el motivo' : 'Ej. La renta estaba mal escrita'}
                className="field-input"
              />
            </Field>
          ) : null}
          <datalist id={`${formId}-reasons`}>
            {REASONS.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </form>
      ) : null}
    </SlideSheet>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="block text-[12px] font-medium text-text-secondary">{label}</span>
      {children}
      {hint ? <span className="block text-[12px] text-text-muted">{hint}</span> : null}
    </label>
  )
}
