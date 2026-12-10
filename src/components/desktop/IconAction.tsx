'use client'

import { Tooltip } from '@base-ui/react/tooltip'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type RowAction = {
  label: string
  icon: LucideIcon
  onSelect: () => void
  destructive?: boolean
  /** Set when the action can't run for this row: the button stays (so every
   *  row lines up) but is faded, and the tooltip says why. */
  unavailable?: string
}

/** Wraps a set of icon actions so their tooltips share one delay. */
export function IconActions({ children }: { children: React.ReactNode }) {
  return (
    <Tooltip.Provider delay={350} closeDelay={0}>
      {children}
    </Tooltip.Provider>
  )
}

/**
 * A row action as an icon button. Its name shows in a small tooltip on hover
 * or focus; once one is open, the next opens at once (shared provider).
 */
export function IconAction({
  action: a,
  subject,
  disabled,
}: {
  action: RowAction
  subject: string
  disabled?: boolean
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        type="button"
        aria-label={`${a.label}: ${subject}`}
        // aria-disabled, not disabled: a disabled button gets no hover, so the
        // tooltip explaining why could never open.
        aria-disabled={a.unavailable ? true : undefined}
        onClick={a.unavailable ? undefined : a.onSelect}
        disabled={disabled}
        className={cn(
          'inline-flex size-8 items-center justify-center rounded-lg text-text-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/40 disabled:opacity-50',
          a.unavailable
            ? 'cursor-default opacity-40'
            : a.destructive
              ? 'hover:bg-crit/[0.08] hover:text-crit'
              : 'hover:bg-shade/[0.05] hover:text-text-primary'
        )}
      >
        <a.icon className="size-4" strokeWidth={1.8} aria-hidden />
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={6} className="z-50">
          <Tooltip.Popup className="row-tip rounded-md bg-[rgb(var(--ink))] px-2 py-1 whitespace-nowrap text-[12px] font-medium leading-none text-white">
            {a.unavailable ?? a.label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

