import { Home } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Stand-in for a house without photos. Honest by design: never a stock photo
 * that could pass for the property.
 */
export default function NoPhoto({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div
      className={cn(
        'flex h-full w-full flex-col items-center justify-center gap-2 bg-[linear-gradient(160deg,rgb(var(--brand-50))_0%,rgb(var(--brand-100))_100%)] text-brand-600',
        className
      )}
    >
      <Home className={compact ? 'size-6' : 'size-8'} strokeWidth={1.6} aria-hidden />
      {compact ? null : <span className="text-[13px] font-medium">Sin fotos todavía</span>}
    </div>
  )
}
