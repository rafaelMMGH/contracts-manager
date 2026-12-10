'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { setThemePreference, useThemePreference, type ThemePreference } from '@/lib/theme'
import { cn } from '@/lib/utils'

const OPTIONS: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: 'system', label: 'Sistema', icon: Monitor },
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Oscuro', icon: Moon },
]

/**
 * Account menu: Sistema / Claro / Oscuro as an icon-only segmented control. Menu radio
 * items, so arrow keys and screen readers treat them as one choice. The menu
 * stays open so the change can be seen and undone.
 */
/** One pill slides to the picked option. */
function useThemePill(theme: ThemePreference) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null)
  useLayoutEffect(() => {
    const el = trackRef.current?.querySelector<HTMLElement>(`[data-theme-option="${theme}"]`)
    if (el) setPill({ x: el.offsetLeft, w: el.offsetWidth })
  }, [theme])
  return { trackRef, pill }
}

function Pill({ pill }: { pill: { x: number; w: number } | null }) {
  return (
    <span
      aria-hidden
      className={cn(
        'theme-pill pointer-events-none absolute left-0 top-[3px] h-[calc(100%-6px)] rounded-[8px]',
        'bg-surface shadow-[0_1px_2px_rgb(var(--tint)/0.08),0_2px_8px_rgb(var(--tint)/0.06)]',
        // In dark the pill is a soft lift, not a white chip.
        '[.dark_&]:bg-shade/[0.12] [.dark_&]:shadow-none',
        !pill && 'opacity-0'
      )}
      style={pill ? { width: pill.w, transform: `translateX(${pill.x}px)` } : undefined}
    />
  )
}

export default function ThemeChoice() {
  const theme = useThemePreference()
  const { trackRef, pill } = useThemePill(theme)

  return (
    <div className="px-2 pb-2 pt-1.5">
      <p aria-hidden className="px-1 pb-2 text-[12.5px] text-text-muted">
        Tema
      </p>
      <MenuPrimitive.RadioGroup
        ref={trackRef}
        aria-label="Tema"
        value={theme}
        onValueChange={(v) => setThemePreference(v as ThemePreference)}
        className="relative flex rounded-[10px] bg-shade/[0.05] p-[3px]"
      >
        <Pill pill={pill} />
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <MenuPrimitive.RadioItem
            key={value}
            value={value}
            closeOnClick={false}
            data-theme-option={value}
            // Icon only: the name is for screen readers and the hover hint.
            aria-label={label}
            title={label}
            className={cn(
              'relative flex h-8 flex-1 cursor-default select-none items-center justify-center gap-1.5 rounded-[8px] px-2.5 text-[13px] outline-none transition-colors duration-200',
              'text-text-muted hover:text-text-primary data-[highlighted]:text-text-primary data-[checked]:text-text-primary',
              // No ring: the menu focuses whatever the pointer is over. A soft fill shows
              // the option under the pointer or keyboard instead.
              'data-[highlighted]:[&:not([data-checked])]:bg-shade/[0.05]'
            )}
          >
            <Icon className="size-4 shrink-0" strokeWidth={1.9} aria-hidden />
          </MenuPrimitive.RadioItem>
        ))}
      </MenuPrimitive.RadioGroup>
    </div>
  )
}

/**
 * The same control outside a menu (the phone profile sheet). Touch has no
 * hover to name an icon, so the labels show. A radio group: arrow keys move
 * the choice, Tab enters and leaves the group.
 */
export function ThemeChoiceInline({ className }: { className?: string }) {
  const theme = useThemePreference()
  const { trackRef, pill } = useThemePill(theme)

  function onKeyDown(e: React.KeyboardEvent) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const i = OPTIONS.findIndex((o) => o.value === theme)
    const next = OPTIONS[(i + step + OPTIONS.length) % OPTIONS.length].value
    setThemePreference(next)
    trackRef.current?.querySelector<HTMLElement>(`[data-theme-option="${next}"]`)?.focus()
  }

  return (
    <div
      ref={trackRef}
      role="radiogroup"
      aria-label="Tema"
      onKeyDown={onKeyDown}
      className={cn('relative flex rounded-[10px] bg-shade/[0.05] p-[3px]', className)}
    >
      <Pill pill={pill} />
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const checked = value === theme
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            data-theme-option={value}
            onClick={() => setThemePreference(value)}
            className={cn(
              'relative flex h-10 flex-1 select-none items-center justify-center gap-1.5 rounded-[8px] px-2 text-[14px] font-medium transition-colors duration-200',
              checked ? 'text-text-primary' : 'text-text-muted active:text-text-primary'
            )}
          >
            <Icon className="size-4 shrink-0" strokeWidth={1.9} aria-hidden />
            {label}
          </button>
        )
      })}
    </div>
  )
}
