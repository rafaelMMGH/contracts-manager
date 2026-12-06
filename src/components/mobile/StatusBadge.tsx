import { cn } from '@/lib/utils'
import { CONTRACT_STATE_LABEL } from '@/lib/contractStates'
import type { MobileBadgeStatus } from './housePlaceholders'

type StatusBadgeProps = {
  status: MobileBadgeStatus
  variant?: 'default' | 'onImage'
  className?: string
  /** When set with por_vencer, label becomes "Vence en Xd" */
  expiresInDays?: number | null
}

const LABELS: Record<MobileBadgeStatus, string> = {
  disponible: 'Disponible',
  apartado: 'Apartado',
  rentado: 'Rentado',
  por_vencer: 'Por vencer',
  vencido: CONTRACT_STATE_LABEL.sinRenovar,
  mantenimiento: 'Mantenimiento',
}

const STYLES = {
  default: {
    disponible: 'bg-emerald-50 text-emerald-700',
    apartado: 'bg-slate-100 text-slate-700',
    rentado: 'bg-yellow-50 text-yellow-800',
    por_vencer: 'bg-red-50 text-red-700',
    vencido: 'bg-red-50 text-red-800',
    mantenimiento: 'bg-blue-50 text-blue-900',
  },
  onImage: {
    disponible:
      'border-emerald-100/55 bg-emerald-800/75 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]',
    apartado:
      'border-slate-100/50 bg-slate-700/80 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]',
    rentado:
      'border-yellow-100/50 bg-yellow-800/75 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]',
    por_vencer:
      'border-red-100/55 bg-red-800/80 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]',
    vencido:
      'border-red-100/55 bg-red-950/80 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]',
    mantenimiento:
      'border-sky-100/45 bg-blue-950/75 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]',
  },
} as const

export default function StatusBadge({
  status,
  variant = 'default',
  className,
  expiresInDays = null,
}: StatusBadgeProps) {
  const label =
    status === 'por_vencer' && expiresInDays != null
      ? `Vence en ${expiresInDays}d`
      : LABELS[status]

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full font-medium leading-none',
        variant === 'onImage'
          ? 'border px-3.5 py-2 text-[12.5px]'
          : 'px-2.5 py-1 text-[12px]',
        STYLES[variant][status],
        className
      )}
    >
      {label}
    </span>
  )
}
