'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from 'react'
import { toast } from 'sonner'
import { BellOff, DoorOpen, FileText, FileSignature, FileWarning, Home, Pencil, PenLine, RefreshCw, RotateCcw, Trash2 } from 'lucide-react'
import { openContractPdf } from '@/lib/openContractPdf'
import { cn } from '@/lib/utils'
import type { LeaseAction } from '@/components/leases/LeaseActionSheet'
import Roll from './Roll'
import type {
  AttentionBand,
  AttentionCommand,
  AttentionItem,
  AttentionSeverity,
  ContractSheetMode,
} from '@/lib/attentionQueue'
import {
  markHouseAvailable,
  undoMarkHouseAvailable,
} from '@/app/(dashboard)/dashboard/attentionActions'
import { IconAction, IconActions, type RowAction } from './IconAction'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { MoreHorizontal } from 'lucide-react'

/** Rows shown before "Mostrar N más", so a long queue can't push everything else down. */
const MAX_ROWS = 4
const SNOOZE_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000
const STORAGE_KEY = 'attention-snoozed'
const STORAGE_EVENT = 'attention-snoozed-change'

/* ── Snooze store: { [itemKey]: untilEpochMs }, this browser only ─────────── */

function readSnoozed(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? '{}'
  } catch {
    return '{}'
  }
}

/** Snapshot for React: the keys still snoozed right now, as a stable string. */
function readLiveSnoozedKeys(): string {
  const map = JSON.parse(readSnoozed()) as Record<string, number>
  const now = Date.now()
  return Object.keys(map)
    .filter((k) => map[k] > now)
    .sort()
    .join('\n')
}

function writeSnoozed(map: Record<string, number>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  window.dispatchEvent(new Event(STORAGE_EVENT))
}

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange)
  window.addEventListener(STORAGE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(STORAGE_EVENT, onChange)
  }
}

/** Queue items minus the ones snoozed in this browser. Shared by the panel and the home summary. */
export function useAttentionQueue(items: AttentionItem[]) {
  const live = useSyncExternalStore(subscribe, readLiveSnoozedKeys, () => '')
  const keys = useMemo(() => items.map((i) => i.key), [items])

  const { visible, snoozed } = useMemo(() => {
    const keys = new Set(live ? live.split('\n') : [])
    return {
      visible: items.filter((i) => !keys.has(i.key)),
      snoozed: items.filter((i) => keys.has(i.key)),
    }
  }, [items, live])

  const snooze = useCallback(
    (key: string) => {
      const current = JSON.parse(readSnoozed()) as Record<string, number>
      const now = Date.now()
      // Keep only live snoozes for items that still exist, so storage doesn't grow forever.
      const next: Record<string, number> = {}
      for (const [k, until] of Object.entries(current)) {
        if (until > now && keys.includes(k)) next[k] = until
      }
      next[key] = now + SNOOZE_DAYS * DAY_MS
      writeSnoozed(next)
    },
    [keys]
  )

  const unsnooze = useCallback((key: string) => {
    const current = JSON.parse(readSnoozed()) as Record<string, number>
    delete current[key]
    writeSnoozed(current)
  }, [])

  return { visible, snoozed, snooze, unsnooze }
}

/* ── Severity styling (DESIGN.md › Web shell › status) ─────────────────────── */

const SEVERITY: Record<AttentionSeverity, { badge: string; count: string }> = {
  crit: { badge: 'bg-crit/10 text-crit', count: 'text-crit' },
  warn: { badge: 'bg-warn-fill/[0.14] text-warn', count: 'text-warn' },
  notice: { badge: 'bg-shade/[0.045] text-text-secondary', count: 'text-text-primary' },
}

/** Horizon buckets, unsigned leases and houses rented without a contract, so every row is counted somewhere. */
export type QueueFilter = AttentionBand | 'orphan'

const bandOf = (i: AttentionItem): QueueFilter => i.band ?? 'orphan'

const BANDS: { id: QueueFilter; label: string; severity: AttentionSeverity }[] = [
  { id: 'expired', label: 'Sin renovar', severity: 'crit' },
  { id: 'd15', label: '0–15 días', severity: 'crit' },
  { id: 'd30', label: '16–30 días', severity: 'warn' },
  { id: 'd60', label: '31–60 días', severity: 'notice' },
  { id: 'draft', label: 'Falta firmar', severity: 'notice' },
  { id: 'orphan', label: 'Sin contrato', severity: 'notice' },
]

/** Left-hand date badge: how far the row is from its expiration. */
function DueBadge({ item, ping = false }: { item: AttentionItem; ping?: boolean }) {
  const { days } = item
  let top: string
  let bottom: string | null
  if (days === null) {
    const Icon = item.kind === 'draft' ? FileSignature : FileWarning
    return (
      <span
        className={cn('flex size-12 shrink-0 items-center justify-center rounded-[10px]', SEVERITY[item.kind === 'draft' ? item.severity : 'notice'].badge)}
        aria-hidden
      >
        <Icon className="size-[18px]" strokeWidth={1.9} />
      </span>
    )
  }
  if (days < 0) {
    // Past the end date: a signed count reads as "days ago" next to the future ones.
    top = `\u2212${-days}`
    bottom = days === -1 ? 'día' : 'días'
  } else if (days === 0) {
    top = 'Hoy'
    bottom = null
  } else {
    top = String(days)
    bottom = days === 1 ? 'día' : 'días'
  }
  return (
    <span
      className={cn(
        'flex size-12 shrink-0 flex-col items-center justify-center rounded-[10px] leading-none',
        SEVERITY[item.severity].badge,
        ping && 'enter-ping'
      )}
      style={ping ? { ['--d' as string]: '900ms' } : undefined}
      aria-hidden
    >
      <span className="text-[16px] font-semibold tabular-nums">{top}</span>
      {bottom ? <span className="mt-1 text-[12px] font-medium">{bottom}</span> : null}
    </span>
  )
}

const primaryBtn =
  'press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-[13px] font-medium text-white transition-colors hover:bg-brand-700 disabled:opacity-60'
function commandIcon(cmd: AttentionCommand) {
  if (cmd.type === 'markAvailable') return Home
  if (cmd.type === 'lease')
    return { terminate: DoorOpen, undo: RotateCcw, delete: Trash2, reopen: PenLine, sign: FileSignature }[cmd.action.kind]
  if (cmd.type === 'sheet') return cmd.mode === 'edit' ? Pencil : RefreshCw
  return FileText
}

/** Ends or deletes a lease: shown last, in red. */
const isDestructive = (cmd: AttentionCommand) =>
  cmd.type === 'lease' && (cmd.action.kind === 'terminate' || cmd.action.kind === 'delete')

export type OpenSheet = (item: AttentionItem, mode: ContractSheetMode) => void

function AttentionRow({
  item,
  index,
  ping,
  onSnooze,
  onUnsnooze,
  onOpenSheet,
  onLeaseAction,
  compact = false,
}: {
  item: AttentionItem
  /** Phones: the main button under the text, the rest in one ⋯ menu. */
  compact?: boolean
  /** Position in the list, for the entrance stagger. */
  index: number
  ping: boolean
  onSnooze: (key: string) => void
  onUnsnooze: (key: string) => void
  onOpenSheet: OpenSheet
  onLeaseAction: (action: LeaseAction) => void
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  /** Runs a status change, then offers "Deshacer" in the toast. */
  const mutate = (cmd: AttentionCommand) =>
    startTransition(async () => {
      try {
        if (cmd.type === 'markAvailable') {
          const changed = await markHouseAvailable(cmd.houseId)
          if (changed)
            toast.success(`${item.subject} ahora está disponible`, {
              action: {
                label: 'Deshacer',
                onClick: () => void undoMarkHouseAvailable(cmd.houseId).then(() => router.refresh()),
              },
            })
        }
      } catch {
        toast.error(`No se pudo actualizar ${item.subject}. Revisa tu conexión e intenta de nuevo.`)
      }
    })

  const run = (cmd: AttentionCommand) => {
    if (cmd.type === 'lease') onLeaseAction(cmd.action)
    else if (cmd.type === 'link') router.push(cmd.href)
    else if (cmd.type === 'pdf') openContractPdf(cmd.contractId)
    else if (cmd.type === 'sheet') onOpenSheet(item, cmd.mode)
    else mutate(cmd)
  }

  const snooze = () => {
    onSnooze(item.key)
    toast(`Pospuesto ${SNOOZE_DAYS} días: ${item.subject}`, {
      action: { label: 'Deshacer', onClick: () => onUnsnooze(item.key) },
    })
  }

  const { primary } = item
  // Everything but the main button, as icons: changes, then Posponer, then the red ones.
  const toAction = (cmd: AttentionCommand): RowAction => ({
    label: cmd.label,
    icon: commandIcon(cmd),
    onSelect: () => run(cmd),
    destructive: isDestructive(cmd),
  })
  const actions: RowAction[] = [
    ...item.more.filter((cmd) => !isDestructive(cmd)).map(toAction),
    { label: `Posponer ${SNOOZE_DAYS} días`, icon: BellOff, onSelect: snooze },
    ...item.more.filter(isDestructive).map(toAction),
  ]

  const primaryButton =
    primary.type === 'link' ? (
      <Link
        href={primary.href}
        className={primaryBtn}
        aria-label={`${primary.label}: ${item.subject}`}
      >
        {primary.label}
      </Link>
    ) : (
      <button
        onClick={() => run(primary)}
        disabled={pending}
        className={primaryBtn}
        aria-label={`${primary.label}: ${item.subject}`}
      >
        {primary.label}
      </button>
    )

  if (compact) {
    // Touch has no hover to name an icon: one menu holds the other actions.
    const firstDestructive = actions.findIndex((a) => a.destructive)
    return (
      <li className="flex items-start gap-3 px-4 py-3.5">
        <DueBadge item={item} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-medium text-text-primary">
            {item.title}
            <span className="sr-only">, {item.due}</span>
          </p>
          <p className="mt-1 truncate text-[12.5px] text-text-muted">{item.meta}</p>
          <div className="mt-2.5">{primaryButton}</div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={pending}
            className="-mr-1.5 flex size-9 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors active:bg-shade/[0.05]"
            aria-label={`Más acciones: ${item.subject}`}
          >
            <MoreHorizontal className="size-[18px]" strokeWidth={1.8} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6}>
            {actions.map((a, n) => (
              <span key={a.label} className="contents">
                {n === firstDestructive && n > 0 ? <DropdownMenuSeparator /> : null}
                <DropdownMenuItem
                  variant={a.destructive ? 'destructive' : 'default'}
                  onClick={a.onSelect}
                >
                  <a.icon strokeWidth={1.75} />
                  {a.label}
                </DropdownMenuItem>
              </span>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </li>
    )
  }

  return (
    <li
      className="enter-row flex items-center gap-3.5 px-5 py-3"
      style={{ ['--d' as string]: '460ms', ['--i' as string]: index }}
    >
      <DueBadge item={item} ping={ping} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium text-text-primary">
          {item.title}
          {/* The badge shows the days visually; screen readers get them here. */}
          <span className="sr-only">, {item.due}</span>
        </p>
        <p className="mt-1 truncate text-[12.5px] text-text-muted">{item.meta}</p>
      </div>
      {primaryButton}
      <div className="-mr-1.5 flex shrink-0 items-center gap-0.5">
        {actions.map((a) => (
          <IconAction key={a.label} action={a} subject={item.subject} disabled={pending} />
        ))}
      </div>
    </li>
  )
}

const DOT: Record<AttentionSeverity, string> = {
  crit: 'bg-crit',
  warn: 'bg-warn-fill',
  notice: 'bg-text-muted',
}

/**
 * The queue at a glance, and its filter. Two groups: the 60-day horizon
 * (by how close the end is) and paperwork (unsigned, rented without contract).
 * Empty buckets recede so the ones with work stand out.
 */
function Horizon({
  items,
  filter,
  onFilter,
  compact = false,
}: {
  items: AttentionItem[]
  filter: QueueFilter | null
  onFilter: (band: QueueFilter | null) => void
  /** Phones: the two groups scroll sideways instead of sharing the width. */
  compact?: boolean
}) {
  const counts = useMemo(() => {
    const c: Record<QueueFilter, number> = { expired: 0, d15: 0, d30: 0, d60: 0, draft: 0, orphan: 0 }
    for (const i of items) c[bandOf(i)] += 1
    return c
  }, [items])

  // One white card slides to the selected band, across both groups.
  const stripRef = useRef<HTMLDivElement>(null)
  const [indicator, setIndicator] = useState<{ x: number; w: number } | null>(null)
  useLayoutEffect(() => {
    const strip = stripRef.current
    if (!strip) return
    const place = () => {
      const el = filter ? strip.querySelector<HTMLElement>(`[data-band="${filter}"]`) : null
      setIndicator((prev) => (el ? { x: el.offsetLeft, w: el.offsetWidth } : prev))
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(strip)
    return () => ro.disconnect()
  }, [filter])

  const band = (b: (typeof BANDS)[number], i: number, first: boolean) => {
    const n = counts[b.id]
    const selected = filter === b.id
    return (
      <button
        key={b.id}
        data-band={b.id}
        type="button"
        aria-pressed={selected}
        // Empty bands stay focusable (aria-disabled, not disabled) so keyboard and
        // screen-reader users can still hear "0 contratos".
        aria-disabled={n === 0 && !selected ? true : undefined}
        onClick={() => {
          if (n === 0 && !selected) return
          onFilter(selected ? null : b.id)
        }}
        className={cn(
          'press focus-inset relative min-w-0 rounded-[10px] px-3.5 py-2.5 text-left transition-colors',
          compact && 'min-w-[104px]',
          // Inset hairline between bands, hidden next to the selected card.
          !first &&
            'before:absolute before:inset-y-3 before:left-0 before:w-px before:bg-shade/[0.07] before:transition-opacity',
          !selected && n > 0 && 'hover:bg-shade/[0.035]',
          n === 0 && 'cursor-default'
        )}
      >
        <span className="flex items-center gap-1.5 whitespace-nowrap text-[12.5px] text-text-secondary">
          <span
            aria-hidden
            className={cn('size-1.5 shrink-0 rounded-full', n > 0 ? DOT[b.severity] : 'bg-shade/[0.14]')}
          />
          {b.label}
        </span>
        <span
          className={cn(
            'mt-1 block text-[20px] leading-tight tabular-nums tracking-[-0.02em]',
            n > 0 ? cn('font-semibold', SEVERITY[b.severity].count) : 'font-medium text-shade/45'
          )}
        >
          <Roll text={String(n)} delay={380 + i * 45} />
          <span className="sr-only"> {n === 1 ? 'contrato' : 'contratos'}</span>
        </span>
      </button>
    )
  }

  const horizon = BANDS.slice(0, 4)
  const paperwork = BANDS.slice(4)
  // The hairlines on either side of the selected card step aside.
  const segment =
    'grid rounded-[12px] bg-shade/[0.03] p-0.5 [&>[aria-pressed=true]+*]:before:opacity-0 [&>[aria-pressed=true]]:before:opacity-0'

  return (
    <div
      ref={stripRef}
      role="group"
      aria-label="Filtrar vencimientos"
      className={cn(
        'relative grid gap-2',
        compact
          ? 'grid-flow-col auto-cols-max overflow-x-auto px-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
          : 'mx-5 grid-cols-[minmax(0,4fr)_minmax(0,2fr)] overflow-x-auto'
      )}
    >
      <span
        aria-hidden
        className={cn(
          'band-indicator pointer-events-none absolute left-0 top-0.5 h-[calc(100%-4px)] rounded-[10px] bg-surface shadow-[0_0_0_1px_rgb(var(--line)),0_1px_2px_rgb(0_0_0/0.05)]',
          (filter === null || !indicator) && 'opacity-0'
        )}
        style={indicator ? { width: indicator.w, transform: `translateX(${indicator.x}px)` } : undefined}
      />
      <div className={cn(segment, 'grid-cols-4')}>{horizon.map((b, i) => band(b, i, i === 0))}</div>
      <div className={cn(segment, 'grid-cols-2')}>
        {paperwork.map((b, i) => band(b, i + horizon.length, i === 0))}
      </div>
    </div>
  )
}

const filterHref = (f: QueueFilter | null) => (f ? `/contracts?vence=${f}` : '/contracts')

export default function AttentionPanel({
  visible,
  snoozed,
  onSnooze,
  onUnsnooze,
  onOpenSheet,
  onLeaseAction,
  compact = false,
}: {
  /** Phones: scrolling bands, stacked rows, actions in a menu. */
  compact?: boolean
  visible: AttentionItem[]
  snoozed: AttentionItem[]
  onSnooze: (key: string) => void
  onUnsnooze: (key: string) => void
  onOpenSheet: OpenSheet
  onLeaseAction: (action: LeaseAction) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [showSnoozed, setShowSnoozed] = useState(false)
  const [filter, setFilter] = useState<QueueFilter | null>(null)
  // After the first filter change, rows use the short swap instead of the entrance.
  const [filterTouched, setFilterTouched] = useState(false)

  // A filter whose bucket emptied (e.g. after Posponer) falls back to everything.
  const activeFilter = filter && visible.some((i) => bandOf(i) === filter) ? filter : null
  const filtered = activeFilter ? visible.filter((i) => bandOf(i) === activeFilter) : visible
  const hidden = Math.max(0, filtered.length - MAX_ROWS)
  const rows = expanded ? filtered : filtered.slice(0, MAX_ROWS)
  const snoozedOpen = showSnoozed && snoozed.length > 0

  return (
    <section
      aria-labelledby="vencimientos-title"
      className="enter-rise flex flex-col overflow-hidden rounded-[20px] border border-border bg-surface"
      style={{ ['--d' as string]: '300ms' }}
    >
      <div className={cn('flex items-baseline gap-2 pb-3 pt-4', compact ? 'px-4' : 'px-5')}>
        <h2 id="vencimientos-title" className="text-[15px] font-semibold text-text-primary">
          Vencimientos
        </h2>
        <span className={cn('min-w-0 truncate text-[12.5px] text-text-muted', compact && 'sr-only')}>
          Lo pendiente y lo que vence en 60 días
        </span>
        <Link
          href={filterHref(activeFilter)}
          className="ml-auto shrink-0 rounded-md text-[13px] font-medium text-brand-600 hover:underline hover:underline-offset-4"
        >
          {activeFilter ? 'Ver en Contratos' : 'Ver contratos'}
        </Link>
      </div>

      <Horizon
        compact={compact}
        items={visible}
        filter={activeFilter}
        onFilter={(f) => {
          setFilterTouched(true)
          setFilter(f)
        }}
      />

      {visible.length === 0 ? (
        <p className="px-5 pb-5 pt-4 text-[13px] text-text-secondary">
          {snoozed.length > 0
            ? 'Nada urgente por ahora. Lo pospuesto vuelve a aparecer en 7 días.'
            : 'Todo en orden. Ningún contrato vence en los próximos 60 días y todos tus inmuebles rentados tienen contrato.'}
        </p>
      ) : (
        <ul
          // A new filter remounts the list so its rows swap in, rather than snapping.
          key={activeFilter ?? 'all'}
          className={cn('mt-2 divide-y divide-border', filterTouched && 'queue-swap')}
        >
          <IconActions>
          {rows.map((item, i) => (
            <AttentionRow
              compact={compact}
              key={item.key}
              item={item}
              index={i}
              ping={i === 0 && item.severity === 'crit' && (item.days ?? 0) < 0 && !filterTouched}
              onSnooze={onSnooze}
              onUnsnooze={onUnsnooze}
              onOpenSheet={onOpenSheet}
              onLeaseAction={onLeaseAction}
            />
          ))}
          </IconActions>
        </ul>
      )}

      {snoozedOpen ? (
        <ul aria-label="Pospuestos" className="divide-y divide-border border-t border-border bg-shade/[0.015]">
          {snoozed.map((item) => (
            <li key={item.key} className="flex items-center gap-3 px-5 py-2.5">
              <BellOff className="size-4 shrink-0 text-text-muted" strokeWidth={1.8} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] text-text-primary">
                  {item.title}
                  <span className="text-text-muted"> · {item.due}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUnsnooze(item.key)}
                aria-label={`Reactivar: ${item.subject}`}
                className="h-8 shrink-0 rounded-lg px-2.5 text-[13px] font-medium text-brand-600 transition-colors hover:bg-shade/[0.04]"
              >
                Reactivar
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {hidden > 0 || (expanded && filtered.length > MAX_ROWS) || snoozed.length > 0 ? (
        <div className="mt-auto flex border-t border-border">
          {hidden > 0 || (expanded && filtered.length > MAX_ROWS) ? (
            <button
              onClick={() => setExpanded((v) => !v)}
              className="focus-inset px-5 py-2.5 text-left text-[13px] font-medium text-brand-600 hover:bg-shade/[0.02]"
            >
              {expanded ? 'Mostrar menos' : `Mostrar ${hidden} más`}
            </button>
          ) : null}
          {snoozed.length > 0 ? (
            <button
              onClick={() => setShowSnoozed((v) => !v)}
              aria-expanded={snoozedOpen}
              className="focus-inset ml-auto px-5 py-2.5 text-[13px] text-text-secondary hover:bg-shade/[0.02] hover:text-text-primary"
            >
              {snoozedOpen
                ? 'Ocultar pospuestos'
                : `${snoozed.length} ${snoozed.length === 1 ? 'pospuesto' : 'pospuestos'}`}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
