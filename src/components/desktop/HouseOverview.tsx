'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, Home, ImagePlus, MoreHorizontal, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import { controlClass, TableStatus } from '@/components/desktop/TablePage'
import Roll from '@/components/desktop/Roll'
import type { MobileHouseDto } from '@/components/mobile/types'
import { PROPERTY_TYPE_LABELS } from '@/components/mobile/housePlaceholders'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { HOUSE_STATUS_DOT, HOUSE_STATUS_LABEL, termTone } from '@/lib/contractStates'
import { daysUntil, leaseToday, monthsBetween, remainingLabel } from '@/lib/leaseRules'
import type { HouseLease, MobileHouseFormDefaults } from '@/lib/mobileHouses'
import { cn } from '@/lib/utils'

const card = 'rounded-[20px] border border-border bg-surface'
const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2, minimumFractionDigits: 0 })
const dateFormat = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** Properties already opened this session: coming back only settles. */
const entered = new Set<string>()

/**
 * Entrance, in reading order: header card → name comes into focus → address →
 * rent rolls up → term fills to today → contracts and their rows → side cards.
 */
const ENTER = { header: 0, title: 60, address: 140, tenant: 220, rent: 260, term: 420, contracts: 200, rows: 320, photos: 280, facts: 340 }
const delay = (ms: number, i?: number) => ({ ['--d' as string]: `${ms}ms`, ...(i == null ? {} : { ['--i' as string]: i }) })

/** Property page on the web shell. Sheets and dialogs live in MobileHouseDetail, which renders this. */
export default function HouseOverview({
  house,
  details,
  ownerName,
  lease,
  action,
  onEdit,
  onRenew,
  onDelete,
  children,
}: {
  house: MobileHouseDto
  details: MobileHouseFormDefaults
  ownerName: string
  /** The lease the property runs on, if any. */
  lease: HouseLease | null
  /** The one main button: sign, renew, see or create the contract. */
  action: React.ReactNode
  onEdit: () => void
  onRenew?: () => void
  onDelete?: () => void
  /** The contracts panel. */
  children: React.ReactNode
}) {
  const [quick] = useState(() => entered.has(house.id))
  useEffect(() => {
    entered.add(house.id)
  }, [house.id])
  const [cover, ...photos] = house.images
  const facts: [string, string][] = [
    ['Propietario', ownerName],
    ['Tipo', PROPERTY_TYPE_LABELS[house.propertyType]],
    ['Colonia', details.colony],
    ['Código postal', details.zipCode],
    ['Ciudad', `${details.city}, ${details.state}`],
    ['Ubicación en el mapa', house.latitude != null && house.longitude != null ? 'Lista' : 'Falta'],
  ]

  return (
    <div className={cn('home-enter space-y-2.5', quick && 'home-quick')}>
      <section className={cn(card, 'enter-rise px-6 py-5')} style={delay(ENTER.header)}>
        <Link
          href="/houses"
          className="inline-flex items-center gap-1.5 rounded-md text-[13px] font-medium text-text-secondary transition-colors hover:text-text-primary"
        >
          <ArrowLeft className="size-3.5" strokeWidth={2} aria-hidden />
          Inmuebles
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <div className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-shade/[0.04] text-text-secondary">
            {cover ? (
              <Image src={cover} alt="" fill sizes="64px" className="object-cover" />
            ) : (
              <Home className="size-5" strokeWidth={1.8} aria-hidden />
            )}
          </div>
          <div className="min-w-[200px] flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="enter-focus text-[20px] font-semibold tracking-tight text-text-primary" style={delay(ENTER.title)}>
                {house.title}
              </h2>
              <TableStatus dot={HOUSE_STATUS_DOT[house.houseStatus]} dashed={house.houseStatus === 'RESERVED'}>
                {HOUSE_STATUS_LABEL[house.houseStatus]}
              </TableStatus>
            </div>
            <p className="enter-rise mt-1 text-[13.5px] text-text-secondary" style={delay(ENTER.address)}>
              {house.address}, {house.city}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onRenew || onDelete ? (
              <DropdownMenu>
                <DropdownMenuTrigger aria-label="Más acciones" className={cn(controlClass, 'w-9 justify-center px-0')}>
                  <MoreHorizontal className="size-4" strokeWidth={2} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-[200px]">
                  {onRenew ? (
                    <DropdownMenuItem onClick={onRenew}>
                      <RefreshCw />
                      Renovar contrato
                    </DropdownMenuItem>
                  ) : null}
                  {onDelete ? (
                    <DropdownMenuItem variant="destructive" onClick={onDelete}>
                      <Trash2 />
                      Eliminar inmueble
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            <button type="button" onClick={onEdit} className={controlClass}>
              <Pencil className="size-3.5" strokeWidth={2} aria-hidden />
              Editar inmueble
            </button>
            {action}
          </div>
        </div>
        <LeaseSummary lease={lease} />
      </section>

      <div className="grid items-start gap-2.5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="enter-rise min-w-0" style={delay(ENTER.contracts)}>
          {children}
        </div>

        <div className="space-y-2.5">
          <section className={cn(card, 'enter-rise p-5')} style={delay(ENTER.photos)}>
            <h3 className="text-[15px] font-semibold text-text-primary">Fotos</h3>
            {cover ? (
              <div className="mt-3 grid grid-cols-4 gap-2">
                {[cover, ...photos].map((url, i) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Abrir foto ${i + 1}`}
                    className={cn(
                      'relative overflow-hidden rounded-lg bg-shade/[0.04]',
                      i === 0 ? 'col-span-4 aspect-[4/3]' : 'aspect-square'
                    )}
                  >
                    <Image src={url} alt="" fill sizes={i === 0 ? '320px' : '72px'} className="object-cover" />
                  </a>
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={onEdit}
                className="mt-3 flex h-24 w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-shade/20 text-[13px] font-medium text-text-secondary transition-colors hover:border-brand-600 hover:text-brand-600"
              >
                <ImagePlus className="size-4" strokeWidth={1.8} aria-hidden />
                Agregar fotos
              </button>
            )}
          </section>

          <section className={cn(card, 'enter-rise p-5')} style={delay(ENTER.facts)}>
            <h3 className="text-[15px] font-semibold text-text-primary">Datos</h3>
            <dl className="mt-2 divide-y divide-border text-[13px]">
              {facts.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-2">
                  <dt className="shrink-0 text-text-secondary">{label}</dt>
                  <dd className="min-w-0 break-words text-right font-medium text-text-primary">{value}</dd>
                </div>
              ))}
            </dl>
            {details.notes.trim() ? (
              <p className="whitespace-pre-line border-t border-border pt-3 text-[13px] leading-relaxed text-text-secondary">
                {details.notes.trim()}
              </p>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  )
}

const caption = 'text-[12.5px] text-text-muted'

/** Who lives there, what they pay and how far into the term they are. */
function LeaseSummary({ lease }: { lease: HouseLease | null }) {
  if (!lease) {
    return (
      <p className="mt-5 border-t border-border pt-4 text-[13px] text-text-secondary">
        Aún no tiene un contrato firmado.
      </p>
    )
  }

  const today = leaseToday()
  const start = new Date(lease.startDate)
  // A planned move-out is the real end.
  const end = lease.moveOut && lease.moveOut <= lease.endDate ? new Date(lease.moveOut) : new Date(lease.endDate)
  const span = end.getTime() - start.getTime()
  const progress = span > 0 ? Math.min(1, Math.max(0, (today.getTime() - start.getTime()) / span)) : 1
  const daysLeft = daysUntil(end, today)
  const months = monthsBetween(start, end) + 1
  const status =
    lease.state === 'proximo'
      ? { text: `Empieza en ${daysUntil(start, today)} días`, tone: 'text-text-secondary' }
      : lease.state === 'sinRenovar'
        ? { text: `Venció hace ${Math.max(1, -daysLeft)} días`, tone: 'text-crit' }
        : {
            text: lease.moveOut ? `Sale el ${dateFormat.format(end)}` : remainingLabel(today, end),
            tone: daysLeft <= 15 ? 'text-crit' : daysLeft <= 30 ? 'text-warn' : 'text-text-secondary',
          }

  return (
    <div className="mt-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-10 gap-y-5 border-t border-border pt-5 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.6fr)]">
      <div className="enter-rise flex min-w-0 items-center gap-3" style={delay(ENTER.tenant)}>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-shade/[0.05] text-[12px] font-semibold text-text-secondary">
          {initialsOf(lease.tenant)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[14px] font-medium text-text-primary">{lease.tenant}</p>
          <p className={caption}>Inquilino</p>
        </div>
      </div>

      <div>
        <p className="text-[14px] font-medium tabular-nums text-text-primary">
          <Roll text={money.format(lease.rent)} delay={ENTER.rent} />
          <span className="font-normal text-text-muted">/mes</span>
        </p>
        <p className={caption}>Pago el día {lease.defaults.startDateDay}</p>
      </div>

      <div className="col-span-2 min-w-0 lg:col-span-1">
        <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
          <span className="text-text-muted">Plazo de {months} meses</span>
          <span className={cn('font-medium', status.tone)}>{status.text}</span>
        </div>
        <div
          role="progressbar"
          aria-label="Plazo transcurrido"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-shade/[0.07]"
        >
          <div
            className={cn('enter-bar h-full rounded-full', lease.state === 'sinRenovar' ? 'bg-crit' : termTone(daysLeft))}
            // The term fills to today, as in Contratos vigentes on Inicio.
            style={{ width: `${Math.round(progress * 100)}%`, ...delay(ENTER.term) }}
          />
        </div>
        <div className={cn('mt-1.5 flex justify-between tabular-nums', caption)}>
          <span>{dateFormat.format(start)}</span>
          <span>{dateFormat.format(new Date(lease.endDate))}</span>
        </div>
      </div>
    </div>
  )
}

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}
