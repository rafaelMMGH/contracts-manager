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
export default function ThemeChoice() {
  const theme = useThemePreference()

  // One pill slides to the picked option.
  const trackRef = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null)
  useLayoutEffect(() => {
    const el = trackRef.current?.querySelector<HTMLElement>(`[data-theme-option="${theme}"]`)
    if (el) setPill({ x: el.offsetLeft, w: el.offsetWidth })
  }, [theme])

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
