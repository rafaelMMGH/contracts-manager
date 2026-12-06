import { AlertTriangle } from 'lucide-react'

/** The lease text is written for Chiapas; rental law changes by state. */
export default function OutsideChiapasNotice({ state }: { state: string }) {
  if (state.trim().toLowerCase() === 'chiapas') return null
  return (
    <p className="flex items-start gap-2 rounded-[10px] bg-warn-fill/[0.14] px-3 py-2.5 text-[13px] text-warn">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden />
      <span>
        Este inmueble está en {state}. El texto del contrato es para Chiapas: revísalo con un abogado
        antes de firmarlo.
      </span>
    </p>
  )
}
