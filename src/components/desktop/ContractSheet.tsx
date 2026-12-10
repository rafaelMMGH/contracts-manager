'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, ArrowRight } from 'lucide-react'
import OutsideChiapasNotice from '@/components/leases/OutsideChiapasNotice'
import SlideSheet from '@/components/SlideSheet'
import { controlClass } from '@/components/desktop/TablePage'
import ContractFormFields from '@/app/(dashboard)/contracts/ContractFormFields'
import { createDraft, saveLeaseTerms } from '@/app/(dashboard)/contracts/actions'
import { openContractPdf } from '@/lib/openContractPdf'
import { notify } from '@/lib/toast'
import { DAY_MS, leaseEnd, leaseToday } from '@/lib/leaseRules'
import { cn } from '@/lib/utils'
import type { AttentionContract, ContractSheetMode } from '@/lib/attentionQueue'

export type ContractSheetState = { mode: ContractSheetMode; contract: AttentionContract } | null

const FORM_ID = 'home-contract-form'

const TITLE: Record<ContractSheetMode, string> = {
  renew: 'Renovar contrato',
  edit: 'Editar contrato',
  create: 'Nuevo contrato',
}

const SUBMIT: Record<ContractSheetMode, string> = {
  renew: 'Guardar borrador',
  edit: 'Guardar cambios',
  create: 'Guardar borrador',
}

const DESCRIPTION: Record<ContractSheetMode, string> = {
  renew: 'Mismas condiciones, empezando al terminar el anterior',
  edit: 'Corrige los datos antes de firmarlo',
  create: 'Guárdalo, imprime el PDF y fírmalo',
}

/** Quick rent changes on renewal, relative to the previous rent. */
const ADJUSTMENTS = [0, 3, 5, 10]

const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })
// Form dates are calendar days; read and print them in UTC so they never shift.
const longDate = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

type Draft = { start: string; months: number; rent: number }

function readDraft(form: HTMLFormElement | null): Draft | null {
  if (!form) return null
  const fd = new FormData(form)
  return {
    start: String(fd.get('startDate') ?? ''),
    months: Number(fd.get('deadline') ?? 0),
    rent: Number(fd.get('rentPrice') ?? 0),
  }
}

/** Live "what you're signing" line: term, end date, rent, and a retroactive start warning. */
function Outcome({
  mode,
  draft,
  saved,
  previousRent,
  onAdjust,
}: {
  mode: ContractSheetMode
  draft: Draft | null
  /** Terms being edited: an unchanged term keeps its saved end date. */
  saved: AttentionContract['edit']
  previousRent: number | null
  onAdjust: (pct: number) => void
}) {
  if (!draft) return null
  const start = new Date(draft.start)
  if (Number.isNaN(start.getTime()) || !draft.months) return null
  const unchanged =
    mode === 'edit' && saved?.startDate === draft.start && Number(saved.deadline) === draft.months
  const end = unchanged && saved.endDate ? new Date(saved.endDate) : leaseEnd(start, draft.months)
  const daysAgo = Math.round((leaseToday().getTime() - start.getTime()) / DAY_MS)
  const change =
    previousRent && draft.rent && draft.rent !== previousRent
      ? Math.round(((draft.rent - previousRent) / previousRent) * 1000) / 10
      : 0

  return (
    <div className="space-y-3 rounded-xl bg-shade/[0.035] p-4">
      <div aria-live="polite">
        <p className="text-[12px] text-text-muted">
          {mode === 'edit' ? 'Contrato' : 'Nuevo contrato'} · {draft.months}{' '}
          {draft.months === 1 ? 'mes' : 'meses'}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[14px] font-medium text-text-primary tabular-nums">
          {longDate.format(start)}
          <ArrowRight className="size-3.5 text-text-muted" strokeWidth={2} aria-label="hasta" />
          {longDate.format(end)}
          <span className="font-normal text-text-secondary">
            · {draft.rent ? `${money.format(draft.rent)}/mes` : 'sin renta'}
            {change !== 0 ? (
              <span className="ml-1 text-text-muted">
                ({change > 0 ? '+' : ''}
                {change}% vs. anterior)
              </span>
            ) : null}
          </span>
        </p>
        {daysAgo > 0 ? (
          <p className="mt-2 flex items-start gap-1.5 text-[12.5px] text-warn">
            <AlertTriangle className="mt-px size-3.5 shrink-0" strokeWidth={2} aria-hidden />
            Empieza hace {daysAgo} {daysAgo === 1 ? 'día' : 'días'}: el contrato será retroactivo.
            {mode === 'renew' ? ' Es normal si el inquilino siguió en el inmueble.' : ''}
          </p>
        ) : null}
      </div>

      {mode === 'renew' && previousRent ? (
        <div role="group" aria-label="Ajustar renta" className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[12.5px] text-text-secondary">Ajustar renta</span>
          {ADJUSTMENTS.map((pct) => {
            const target = Math.round(previousRent * (1 + pct / 100))
            const on = draft.rent === target
            return (
              <button
                key={pct}
                type="button"
                aria-pressed={on}
                onClick={() => onAdjust(pct)}
                className={cn(
                  'h-7 rounded-full border px-2.5 text-[12.5px] tabular-nums transition-colors',
                  on
                    ? 'border-brand-600 bg-brand-50 font-medium text-brand-600'
                    : 'border-border bg-surface text-text-secondary hover:border-shade/20 hover:text-text-primary'
                )}
              >
                {pct === 0 ? 'Igual' : `+${pct}%`}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

/**
 * Renew, edit or create a contract, from the home queue or the property page,
 * without leaving either.
 */
export default function ContractSheet({
  state,
  tenants,
  onClose,
  onEdited,
}: {
  /** Keep it stable between renders: a new object reads the form again. */
  state: ContractSheetState
  tenants: { id: string; fullName: string }[]
  onClose: () => void
  /** After saving an edit, instead of the toast. */
  onEdited?: () => void
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const formRef = useRef<HTMLFormElement>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  // The last one stays while the mobile drawer slides away.
  const [shown, setShown] = useState(state)
  if (state && state !== shown) setShown(state)
  const mode = shown?.mode ?? 'create'
  const contract = shown?.contract
  const previousRent = Number(contract?.renew?.rentPrice ?? 0) || null

  const who = contract?.tenantName ?? contract?.houseLabel
  const title = who ? `${TITLE[mode]} · ${who}` : TITLE[mode]

  const sync = useCallback(() => setDraft(readDraft(formRef.current)), [])
  // Read the prefilled values once the form mounts for this row.
  useEffect(() => {
    if (!state) return
    const id = requestAnimationFrame(sync)
    return () => cancelAnimationFrame(id)
  }, [state, sync])

  function adjust(pct: number) {
    const input = formRef.current?.elements.namedItem('rentPrice')
    if (!(input instanceof HTMLInputElement) || !previousRent) return
    input.value = String(Math.round(previousRent * (1 + pct / 100)))
    sync()
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      try {
        const editing = mode === 'edit' && contract?.contractId
        const result = editing
          ? await saveLeaseTerms(contract.contractId!, fd)
          : await createDraft(fd)
        if (!result.ok) {
          notify.error(result.error)
          return
        }
        if (editing) {
          if (onEdited) onEdited()
          else notify.updated('Contrato')
        } else {
          const { id } = result
          // Next real-world step: the document to sign.
          toast.success(
            mode === 'renew' ? `Renovación de ${who} en borrador` : 'Borrador guardado',
            {
              description: 'Imprime el PDF y, ya firmado, márcalo como firmado.',
              action: { label: 'Ver PDF', onClick: () => openContractPdf(id) },
              duration: 10000,
            }
          )
        }
        onClose()
        router.refresh()
      } catch {
        notify.saveError()
      }
    })
  }

  return (
    <SlideSheet
      open={state !== null}
      onClose={onClose}
      title={title}
      description={DESCRIPTION[mode]}
      footerNote={mode === 'edit' ? 'El PDF usará estos datos' : 'Queda en borrador hasta que lo firmes'}
      width={640}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className={cn(controlClass, 'max-md:hidden')}
          >
            Cancelar
          </button>
          <button
            type="submit"
            form={FORM_ID}
            disabled={pending}
            className="btn-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? 'Guardando…' : SUBMIT[mode]}
          </button>
        </>
      }
    >
      {contract ? (
        <form
          // Fresh defaults per row and mode.
          key={`${mode}-${contract.contractId ?? contract.houseId}`}
          ref={formRef}
          id={FORM_ID}
          onSubmit={onSubmit}
          onInput={sync}
          onChange={sync}
          className="space-y-4"
        >
          <OutsideChiapasNotice state={contract.houseState} />
          <ContractFormFields
            house={{ id: contract.houseId, label: contract.houseLabel }}
            tenants={tenants}
            defaults={
              mode === 'edit'
                ? (contract.edit ?? undefined)
                : mode === 'renew'
                  ? (contract.renew ?? undefined)
                  : undefined
            }
          />
          <Outcome mode={mode} draft={draft} saved={contract.edit} previousRent={previousRent} onAdjust={adjust} />
        </form>
      ) : null}
    </SlideSheet>
  )
}
