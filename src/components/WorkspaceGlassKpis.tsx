'use client'

import Link from 'next/link'
import { FileText, Home, TrendingUp, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatCompactCurrency } from '@/lib/formatCompactCurrency'

export type WorkspaceKpiData = {
  totalHouses: number
  activeContracts: number
  monthlyIncome: number
  /** Rent of leases past their end with nothing replacing them (Sin renovar). */
  lapsedIncome?: number
}

type KpiKey = 'totalHouses' | 'activeContracts' | 'monthlyIncome'

type ChipTone = 'olive' | 'teal' | 'slate'

const CARDS: {
  key: KpiKey
  label: string
  href: string
  icon: LucideIcon
  tone: ChipTone
  format: (value: number) => string
  sub?: string
}[] = [
  {
    key: 'totalHouses',
    label: 'Inmuebles',
    href: '/houses',
    icon: Home,
    tone: 'olive',
    format: (v) => String(v),
  },
  {
    key: 'activeContracts',
    label: 'Contratos vigentes',
    href: '/contracts',
    icon: FileText,
    tone: 'teal',
    format: (v) => String(v),
  },
  {
    key: 'monthlyIncome',
    label: 'Renta vigente',
    href: '/contracts',
    icon: TrendingUp,
    tone: 'slate',
    format: formatCompactCurrency,
    sub: 'al mes',
  },
]

/**
 * Fjord chips — olive, deep teal, slate blue — for the phone home's KPI tiles
 * (the web home has its own Cartera tiles). The first tile is the vivid olive
 * pane, so its chip turns to white glass.
 */
const CHIP_CLASS: Record<ChipTone, string> = {
  olive:
    'bg-gradient-to-br from-brand-400 to-brand-600 shadow-[0_4px_12px_rgb(var(--brand-500)/0.35)] max-md:bg-none max-md:bg-white/90 max-md:text-brand-600 max-md:shadow-[inset_0_1px_0_rgba(255,255,255,1),0_6px_14px_-6px_rgb(var(--tint)/0.35)]',
  teal:
    'bg-gradient-to-br from-[rgb(var(--fjord-teal)/0.75)] to-[rgb(var(--fjord-teal))] shadow-[0_4px_12px_rgb(var(--fjord-teal)/0.35)] max-md:shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_6px_14px_-4px_rgb(var(--fjord-teal)/0.5)]',
  slate:
    'bg-gradient-to-br from-[rgb(var(--fjord-slate)/0.75)] to-[rgb(var(--fjord-slate))] shadow-[0_4px_12px_rgb(var(--fjord-slate)/0.35)] max-md:shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_6px_14px_-4px_rgb(var(--fjord-slate)/0.5)]',
}

type WorkspaceGlassKpisProps = {
  data: WorkspaceKpiData
  className?: string
}

export function WorkspaceGlassKpis({ data, className }: WorkspaceGlassKpisProps) {
  return (
    <div className={cn('-mx-1 md:mx-0', className)}>
      {/*
        overflow-x-auto also clips Y (shadows). Keep padding inside the
        scrollport so the glass glow isn't cut at the row edge.
      */}
      <div className="flex gap-3 overflow-x-auto px-1 pt-2 pb-10 [-ms-overflow-style:none] [scrollbar-width:none] md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:p-0 [&::-webkit-scrollbar]:hidden">
        {CARDS.map((card, i) => {
          const Icon = card.icon
          const value = data[card.key]
          const vivid = i === 0
          return (
            <Link
              key={card.key}
              href={card.href}
              className={cn(
                'kpi-card liquid-glass-tile flex min-h-[168px] w-[min(42vw,160px)] shrink-0 flex-col justify-between rounded-[28px] p-4 transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98] md:min-h-[200px] md:w-auto md:rounded-[32px] md:p-5',
                vivid && 'glass-vivid'
              )}
              style={{ animationDelay: `${i * 75}ms` }}
            >
            <div className="flex items-start gap-2.5">
              <span
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-full text-white',
                  CHIP_CLASS[card.tone]
                )}
              >
                <Icon className="size-3.5" strokeWidth={2.2} />
              </span>
              <span className={cn('min-w-0 flex-1 text-right text-[13px] font-medium leading-snug text-text-primary', vivid && 'max-md:text-white')}>
                {card.label}
              </span>
            </div>
              <div className="text-right">
                <p className={cn('tabular text-[40px] font-semibold leading-none tracking-tight text-text-primary md:text-[44px]', vivid && 'max-md:text-white')}>
                  {card.format(value)}
                </p>
                {card.key === 'monthlyIncome' && data.lapsedIncome ? (
                  <p className="mt-1.5 text-[12px] font-medium text-crit">
                    + {formatCompactCurrency(data.lapsedIncome)} sin renovar
                  </p>
                ) : card.sub ? (
                  <p className={cn('mt-1.5 text-[12px] text-text-muted', vivid && 'max-md:text-white/80')}>{card.sub}</p>
                ) : null}
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

type WorkspaceHomeHeaderProps = {
  userName?: string | null
  kpis: WorkspaceKpiData
  className?: string
}

export function WorkspaceHomeHeader({
  userName,
  kpis,
  className,
}: WorkspaceHomeHeaderProps) {
  const firstName = userName?.split(' ')[0] ?? 'Usuario'

  return (
    <header className={cn('space-y-6 md:space-y-8', className)}>
      <h1 className="max-w-[18ch] text-[32px] font-semibold leading-[1.1] tracking-tight text-text-primary text-balance md:text-[40px]">
        Espacio de {firstName}
      </h1>

      <WorkspaceGlassKpis data={kpis} />
    </header>
  )
}
