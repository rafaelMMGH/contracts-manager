import { cn } from '@/lib/utils'
import { CONTRACT_STATE_LABEL, HOUSE_STATUS_DOT } from '@/lib/contractStates'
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

/** Same dots as the web's status chips: only the dot carries the status color. */
const DOT: Record<MobileBadgeStatus, string> = {
  disponible: HOUSE_STATUS_DOT.AVAILABLE,
  apartado: HOUSE_STATUS_DOT.RESERVED,
  rentado: HOUSE_STATUS_DOT.RENTED,
  mantenimiento: HOUSE_STATUS_DOT.MAINTENANCE,
  por_vencer: 'bg-warn-fill',
  vencido: 'bg-crit',
}

/**
 * The web's outlined status chip. On a photo it is a solid surface pill, so it
 * reads on any image without glass.
 */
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
        'inline-flex items-center gap-1.5 whitespace-nowrap border bg-surface font-medium leading-none text-text-primary',
        status === 'apartado' ? 'border-dashed border-border' : 'border-border',
        variant === 'onImage'
          ? 'h-8 rounded-full border-transparent px-3 text-[12.5px]'
          : 'h-6 rounded-md px-2 text-[12px]',
        className
      )}
    >
      <span className={cn('size-1.5 shrink-0 rounded-full', DOT[status])} aria-hidden />
      {label}
    </span>
  )
}
