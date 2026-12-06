'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useMemo, useState, useSyncExternalStore, useTransition } from 'react'
import { toast } from 'sonner'
import { BellOff, CalendarX2, DoorOpen, FileText, FileWarning, Home, MoreHorizontal, Pencil, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import Roll from './Roll'
import type {
  AttentionBand,
  AttentionCommand,
  AttentionItem,
  AttentionSeverity,
  ContractSheetMode,
} from '@/lib/attentionQueue'
import {
  markContractExpired,
  markHouseAvailable,
  moveOutTenant,
  undoMarkContractExpired,
  undoMarkHouseAvailable,
  undoMoveOutTenant,
} from '@/app/(dashboard)/dashboard/attentionActions'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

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
  notice: { badge: 'bg-black/[0.045] text-text-secondary', count: 'text-text-primary' },
}

/** Horizon buckets plus houses rented without a contract, so every row is counted somewhere. */
export type QueueFilter = AttentionBand | 'orphan'

const bandOf = (i: AttentionItem): QueueFilter => i.band ?? 'orphan'

const BANDS: { id: QueueFilter; label: string; severity: AttentionSeverity }[] = [
  { id: 'expired', label: 'Sin renovar', severity: 'crit' },
  { id: 'd15', label: '0–15 días', severity: 'crit' },
  { id: 'd30', label: '16–30 días', severity: 'warn' },
  { id: 'd60', label: '31–60 días', severity: 'notice' },
  { id: 'orphan', label: 'Sin contrato', severity: 'notice' },
]

/** Left-hand date badge: how far the row is from its expiration. */
function DueBadge({ item, ping = false }: { item: AttentionItem; ping?: boolean }) {
  const { days } = item
  let top: string
  let bottom: string | null
  if (days === null) {
    return (
      <span
        className={cn('flex size-12 shrink-0 items-center justify-center rounded-[10px]', SEVERITY.notice.badge)}
        aria-hidden
      >
        <FileWarning className="size-[18px]" strokeWidth={1.9} />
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
const iconBtn =
  'flex size-8 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-black/[0.05] hover:text-text-primary data-[popup-open]:bg-black/[0.05] disabled:opacity-50'

function commandIcon(cmd: AttentionCommand) {
  if (cmd.type === 'markExpired') return CalendarX2
  if (cmd.type === 'markAvailable') return Home
  if (cmd.type === 'moveOut') return DoorOpen
  if (cmd.type === 'sheet') return cmd.mode === 'edit' ? Pencil : RefreshCw
  return FileText
}

export type OpenSheet = (item: AttentionItem, mode: ContractSheetMode) => void

function AttentionRow({
  item,
  index,
  ping,
  onSnooze,
  onUnsnooze,
  onOpenSheet,
}: {
  item: AttentionItem
  /** Position in the list, for the entrance stagger. */
  index: number
  ping: boolean
  onSnooze: (key: string) => void
  onUnsnooze: (key: string) => void
  onOpenSheet: OpenSheet
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  /** Move-out cancels a contract: it asks first, then still offers Deshacer. */
  const [confirmMoveOut, setConfirmMoveOut] = useState<AttentionCommand | null>(null)

  /** Runs a status change, then offers "Deshacer" in the toast. */
  const mutate = (cmd: AttentionCommand) =>
    startTransition(async () => {
      try {
        if (cmd.type === 'markExpired') {
          const changed = await markContractExpired(cmd.contractId)
          if (changed)
            toast.success(`Contrato de ${item.subject} marcado como terminado`, {
              action: {
                label: 'Deshacer',
                onClick: () => void undoMarkContractExpired(cmd.contractId).then(() => router.refresh()),
              },
            })
        }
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
        if (cmd.type === 'moveOut') {
          const previous = await moveOutTenant(cmd.contractId)
          if (previous)
            toast.success(`${item.contract.houseLabel} liberado; el contrato de ${item.subject} quedó cancelado`, {
              action: {
                label: 'Deshacer',
                onClick: () => void undoMoveOutTenant(cmd.contractId, previous).then(() => router.refresh()),
              },
            })
        }
      } catch {
        toast.error(`No se pudo actualizar ${item.subject}. Revisa tu conexión e intenta de nuevo.`)
      }
    })

  const run = (cmd: AttentionCommand) => {
    if (cmd.type === 'moveOut') setConfirmMoveOut(cmd)
    else if (cmd.type === 'link') router.push(cmd.href)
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

  return (
    <li
      className="enter-row flex items-center gap-3.5 px-4 py-3"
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
      {primary.type === 'link' ? (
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
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          className={iconBtn}
          disabled={pending}
          aria-label={`Más acciones para ${item.subject}`}
        >
          <MoreHorizontal className="size-4" strokeWidth={2} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[220px]">
          {item.more.filter((cmd) => cmd.type !== 'moveOut').map((cmd) => {
            const Icon = commandIcon(cmd)
            return (
              <DropdownMenuItem
                key={cmd.label}
                onClick={() => run(cmd)}
                className="min-h-9 py-2 text-[13.5px]"
              >
                <Icon className="size-4" />
                {cmd.label}
              </DropdownMenuItem>
            )
          })}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={snooze} className="min-h-9 py-2 text-[13.5px]">
            <BellOff className="size-4" />
            Posponer {SNOOZE_DAYS} días
          </DropdownMenuItem>
          {item.more
            .filter((cmd) => cmd.type === 'moveOut')
            .map((cmd) => (
              <div key={cmd.label}>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => run(cmd)}
                  className="min-h-9 py-2 text-[13.5px]"
                >
                  <DoorOpen className="size-4" />
                  {cmd.label}
                </DropdownMenuItem>
              </div>
            ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog
        open={confirmMoveOut !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmMoveOut(null)
        }}
      >
        <AlertDialogContent className="max-w-[420px] gap-5 p-5">
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle className="text-[15px] font-semibold text-text-primary">
              ¿{item.subject} ya dejó {item.contract.houseLabel}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[13.5px] leading-relaxed text-text-secondary">
              Se cancela su contrato y {item.contract.houseLabel} pasa a Disponible. El contrato
              queda como Terminado en el historial, y puedes deshacerlo justo después.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row justify-end gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => setConfirmMoveOut(null)}
              className="h-9 rounded-lg px-3 text-[13px] font-medium text-text-secondary transition-colors hover:bg-black/[0.05] hover:text-text-primary"
            >
              No, mantener
            </button>
            <button
              type="button"
              onClick={() => {
                const cmd = confirmMoveOut
                setConfirmMoveOut(null)
                if (cmd) mutate(cmd)
              }}
              className="h-9 rounded-lg bg-crit px-3 text-[13px] font-medium text-white transition-colors hover:bg-[#991B1B]"
            >
              Cancelar contrato y liberar
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  )
}

/** 60-day horizon: four buckets that double as a filter for the list below. */
function Horizon({
  items,
  filter,
  onFilter,
}: {
  items: AttentionItem[]
  filter: QueueFilter | null
  onFilter: (band: QueueFilter | null) => void
}) {
  const counts = useMemo(() => {
    const c: Record<QueueFilter, number> = { expired: 0, d15: 0, d30: 0, d60: 0, orphan: 0 }
    for (const i of items) c[bandOf(i)] += 1
    return c
  }, [items])

  return (
    <div
      role="group"
      aria-label="Filtrar vencimientos"
      className="relative mx-4 grid grid-cols-5 overflow-x-auto rounded-[10px] bg-black/[0.03]"
    >
      {/* One white card slides to the selected band instead of each band repainting. */}
      <span
        aria-hidden
        className={cn(
          'band-indicator pointer-events-none absolute inset-y-0 left-0 w-1/5 rounded-[10px] bg-white shadow-[inset_0_0_0_1px_rgb(var(--line)),0_1px_2px_rgb(0_0_0/0.04)]',
          filter === null && 'opacity-0'
        )}
        style={{ transform: `translateX(${Math.max(0, BANDS.findIndex((b) => b.id === filter)) * 100}%)` }}
      />
      {BANDS.map((band, i) => {
        const n = counts[band.id]
        const selected = filter === band.id
        return (
          <button
            key={band.id}
            type="button"
            aria-pressed={selected}
            // Empty bands stay focusable (aria-disabled, not disabled) so keyboard and
            // screen-reader users can still hear "0 contratos".
            aria-disabled={n === 0 && !selected ? true : undefined}
            onClick={() => {
              if (n === 0 && !selected) return
              onFilter(selected ? null : band.id)
            }}
            className={cn(
              'press focus-inset relative px-3 py-2.5 text-left transition-colors',
              i > 0 && 'border-l border-black/[0.06]',
              !selected && n > 0 && 'hover:bg-black/[0.03]',
              n === 0 && 'cursor-default'
            )}
          >
            <span className="block whitespace-nowrap text-[12.5px] text-text-muted">{band.label}</span>
            <span
              className={cn(
                'mt-0.5 block text-[20px] font-semibold leading-tight tabular-nums',
                n > 0 ? SEVERITY[band.severity].count : 'text-text-muted'
              )}
            >
              <Roll text={String(n)} delay={380 + i * 45} />
              <span className="sr-only"> {n === 1 ? 'contrato' : 'contratos'}</span>
            </span>
          </button>
        )
      })}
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
}: {
  visible: AttentionItem[]
  snoozed: AttentionItem[]
  onSnooze: (key: string) => void
  onUnsnooze: (key: string) => void
  onOpenSheet: OpenSheet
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
      className="enter-rise flex flex-col rounded-xl border border-border bg-white"
      style={{ ['--d' as string]: '300ms' }}
    >
      <div className="flex items-baseline gap-2 px-4 pb-3 pt-4">
        <h2 id="vencimientos-title" className="text-[15px] font-semibold text-text-primary">
          Vencimientos
        </h2>
        <span className="min-w-0 truncate text-[12.5px] text-text-muted">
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
        items={visible}
        filter={activeFilter}
        onFilter={(f) => {
          setFilterTouched(true)
          setFilter(f)
        }}
      />

      {visible.length === 0 ? (
        <p className="px-4 pb-5 pt-4 text-[13px] text-text-secondary">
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
          {rows.map((item, i) => (
            <AttentionRow
              key={item.key}
              item={item}
              index={i}
              ping={i === 0 && item.severity === 'crit' && (item.days ?? 0) < 0 && !filterTouched}
              onSnooze={onSnooze}
              onUnsnooze={onUnsnooze}
              onOpenSheet={onOpenSheet}
            />
          ))}
        </ul>
      )}

      {snoozedOpen ? (
        <ul aria-label="Pospuestos" className="divide-y divide-border border-t border-border bg-black/[0.015]">
          {snoozed.map((item) => (
            <li key={item.key} className="flex items-center gap-3 px-4 py-2.5">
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
                className="h-8 shrink-0 rounded-lg px-2.5 text-[13px] font-medium text-brand-600 transition-colors hover:bg-black/[0.04]"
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
              className="focus-inset px-4 py-2.5 text-left text-[13px] font-medium text-brand-600 hover:bg-black/[0.02]"
            >
              {expanded ? 'Mostrar menos' : `Mostrar ${hidden} más`}
            </button>
          ) : null}
          {snoozed.length > 0 ? (
            <button
              onClick={() => setShowSnoozed((v) => !v)}
              aria-expanded={snoozedOpen}
              className="focus-inset ml-auto px-4 py-2.5 text-[13px] text-text-secondary hover:bg-black/[0.02] hover:text-text-primary"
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
