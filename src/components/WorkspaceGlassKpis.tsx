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

type ChipTone = 'brand' | 'teal' | 'slate'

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
    tone: 'teal',
    format: (v) => String(v),
  },
  {
    key: 'activeContracts',
    label: 'Contratos vigentes',
    href: '/contracts',
    icon: FileText,
    tone: 'slate',
    format: (v) => String(v),
  },
  {
    key: 'monthlyIncome',
    label: 'Renta vigente',
    href: '/contracts',
    icon: TrendingUp,
    tone: 'brand',
    format: formatCompactCurrency,
    sub: 'al mes',
  },
]

/**
 * The web Cartera tiles' identity tints: non-status hues only (brand blue,
 * fjord teal, fjord slate), so they never read as a status.
 */
const CHIP_CLASS: Record<ChipTone, string> = {
  brand: 'bg-brand-600/10 text-brand-600',
  teal: 'bg-[rgb(var(--fjord-teal)/0.12)] text-[rgb(var(--fjord-teal))]',
  slate: 'bg-[rgb(var(--fjord-slate)/0.14)] text-[rgb(74_100_140)]',
}

type WorkspaceGlassKpisProps = {
  data: WorkspaceKpiData
  className?: string
}

export function WorkspaceGlassKpis({ data, className }: WorkspaceGlassKpisProps) {
  return (
    <div className={cn('-mx-1 md:mx-0', className)}>
      {/*
        Scrolls sideways on phones; the cards are flat, so no room for shadows.
      */}
      <div className="flex gap-3 overflow-x-auto px-1 pt-2 pb-2 [-ms-overflow-style:none] [scrollbar-width:none] md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:p-0 [&::-webkit-scrollbar]:hidden">
        {CARDS.map((card, i) => {
          const Icon = card.icon
          const value = data[card.key]
          return (
            <Link
              key={card.key}
              href={card.href}
              className={cn(
                'kpi-card liquid-glass-tile flex min-h-[148px] w-[min(42vw,160px)] shrink-0 flex-col justify-between rounded-[20px] p-4 transition-transform duration-200 active:scale-[0.98] md:min-h-[200px] md:w-auto md:p-5'
              )}
              style={{ animationDelay: `${i * 75}ms` }}
            >
            <div className="flex items-start gap-2.5">
              <span
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-lg',
                  CHIP_CLASS[card.tone]
                )}
              >
                <Icon className="size-4" strokeWidth={1.9} />
              </span>
              <span className={cn('min-w-0 flex-1 text-right text-[13px] font-medium leading-snug text-text-secondary')}>
                {card.label}
              </span>
            </div>
              <div className="text-right">
                <p className="tabular text-[32px] font-semibold leading-none tracking-tight text-text-primary md:text-[44px]">
                  {card.format(value)}
                </p>
                {card.key === 'monthlyIncome' && data.lapsedIncome ? (
                  <p className="mt-1.5 text-[12px] font-medium text-crit">
                    + {formatCompactCurrency(data.lapsedIncome)} sin renovar
                  </p>
                ) : card.sub ? (
                  <p className="mt-1.5 text-[12px] text-text-muted">{card.sub}</p>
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
      <h1 className="max-w-[18ch] text-[28px] font-semibold leading-tight tracking-[-0.02em] text-text-primary text-balance md:text-[40px]">
        Espacio de {firstName}
      </h1>

      <WorkspaceGlassKpis data={kpis} />
    </header>
  )
}
