'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  ChevronUp,
  Download,
  Layers,
  ListFilter,
  Search,
  X,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { compareCells, groupRows, type Cell, type Dir, type GroupLine } from '@/lib/tableGroups'
import { cn } from '@/lib/utils'
import { matches } from './searchCore'
import Roll from './Roll'
import { IconAction, IconActions, type RowAction } from './IconAction'
import { useTableLayout } from './useTableLayout'

/**
 * The list pages (Inmuebles, Contratos, Inquilinos, Propietarios) share this
 * layout: a header card with the status tabs, then a card with search, filters,
 * CSV export, row grouping, a sortable table with movable columns and pagination. See DESIGN.md › Table pages.
 */

export type TableColumn<T> = {
  id: string
  label: string
  cell: (row: T) => React.ReactNode
  /** Makes the header a sort button. Empty values always go last. */
  sort?: (row: T) => Cell
  /**
   * Lets people group rows by this column: the group a row falls in. Groups are
   * ordered by `sort`. The first column names the row, so if it
   * groups (several rows per name) it also needs `keepWhenGrouped`.
   */
  group?: (row: T) => string
  /** Grouping hides the column; keep it when groups say less than the cell (month vs. day). */
  keepWhenGrouped?: boolean
  /** On the cells only. */
  className?: string
  /** On the header and the cells, e.g. to hide the column on narrow windows. */
  columnClassName?: string
}

export type TableTab = {
  id: string
  label: string
  count: number
  /** Tabs kept in the URL are links; the rest call `onTabChange`. */
  href?: string
}

export type TableFilter = {
  label: string
  /** '' means no filter. */
  value: string
  allLabel: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}

export type { RowAction } from './IconAction'

type Props<T> = {
  /** Also names the saved layout (groups and column order). */
  title: string
  description: React.ReactNode
  /** Main button, top right of the header card. */
  action?: React.ReactNode
  tabs: TableTab[]
  activeTab: string
  onTabChange?: (id: string) => void
  /** Already narrowed by the active tab and filters. */
  rows: T[]
  rowLabel: (row: T) => string
  columns: TableColumn<T>[]
  searchText: (row: T) => string
  filters?: TableFilter[]
  rowActions: (row: T) => RowAction[]
  exportName: string
  exportColumns: [header: string, value: (row: T) => Cell][]
  empty: React.ReactNode
  /** Minimum width before the table scrolls sideways. */
  tableClassName?: string
}

const PAGE_SIZES = [10, 25, 50]

export const controlClass =
  'inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-[13px] font-medium text-text-primary transition-colors hover:bg-shade/[0.03] disabled:pointer-events-none disabled:opacity-40'
const inputFocus =
  'focus:ring-0 focus:ring-offset-0 focus-visible:[outline:2px_solid_rgb(var(--brand-600))] focus-visible:[outline-offset:2px]'
const checkboxClass = cn(
  'block size-[18px] cursor-pointer rounded-[5px] border-shade/20 bg-surface text-brand-600',
  inputFocus
)
const panelActionClass =
  'h-8 rounded-lg px-2 text-[13px] font-medium text-brand-600 transition-colors hover:bg-brand-50'
const menuItemClass = 'min-h-9 py-1.5 text-[13.5px]'

function csvCell(value: Cell) {
  let s = value == null ? '' : String(value)
  // Spreadsheets run text that starts like a formula.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

function downloadCsv<T>(name: string, columns: Props<T>['exportColumns'], rows: T[]) {
  const lines = [
    columns.map(([header]) => csvCell(header)),
    ...rows.map((row) => columns.map(([, value]) => csvCell(value(row)))),
  ].map((cells) => cells.join(','))
  // The BOM makes Excel read the accents as UTF-8.
  const url = URL.createObjectURL(
    new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  )
  const a = document.createElement('a')
  a.href = url
  a.download = `${name}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** 1 … 4 5 6 … 12; null is a gap. */
function pageList(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const start = Math.max(2, Math.min(current - 1, total - 4))
  const end = Math.min(total - 1, Math.max(current + 1, 5))
  const middle = Array.from({ length: end - start + 1 }, (_, i) => start + i)
  return [1, ...(start > 2 ? [null] : []), ...middle, ...(end < total - 1 ? [null] : []), total]
}

/** Pages already seen. Survives client navigation, not reloads, like the home entrance. */
const entered = new Set<string>()
/** Entrance delays in ms, in reading order: title, tabs, table, rows. */
const ENTER = { title: 40, description: 120, counts: 180, table: 220, rows: 340 }
/** When the last row has arrived (delay + 5 steps of 55ms + 380ms). */
const ENTER_DONE = 1000

/**
 * Slides the selected tab's fill over from the tab that had it. The fill sits inside
 * its own tab, so it is right without any script.
 */
function useTabSlide(activeTab: string) {
  const navRef = useRef<HTMLElement>(null)
  const lastTab = useRef(activeTab)
  useLayoutEffect(() => {
    const tabs = Array.from(navRef.current?.querySelectorAll<HTMLElement>('[data-tab]') ?? [])
    const from = tabs.find((el) => el.dataset.tab === lastTab.current)
    const to = tabs.find((el) => el.dataset.tab === activeTab)
    lastTab.current = activeTab
    if (!from || !to || from === to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const a = from.getBoundingClientRect()
    const b = to.getBoundingClientRect()
    // Width rather than scale, which would squash the round ends.
    to.querySelector('[data-tab-fill]')?.animate(
      [
        { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)`, width: `${a.width}px` },
        { transform: 'none', width: `${b.width}px` },
      ],
      { duration: 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
    )
  }, [activeTab])
  return navRef
}

export default function TablePage<T extends { id: string }>({
  title,
  description,
  action,
  tabs,
  activeTab,
  onTabChange,
  rows,
  rowLabel,
  columns: baseColumns,
  searchText,
  filters = [],
  rowActions,
  exportName,
  exportColumns,
  empty,
  tableClassName = 'min-w-[820px]',
}: Props<T>) {
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ id: string; dir: Dir } | null>(null)
  const { grouping, setGrouping, orders, setOrders } = useTableLayout(title)
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  // A header moves the column or groups by it; a chip from the group panel also ungroups.
  const [dragging, setDragging] = useState<{ id: string; from: 'header' | 'chip' } | null>(null)
  const [dropSpot, setDropSpot] = useState<{ id: string; after: boolean } | null>(null)
  const [announcement, setAnnouncement] = useState('')

  // Column order people chose, per set of columns: Contratos swaps them between tabs.
  const columnSet = baseColumns.map((c) => c.id).join()
  const order = orders[columnSet]
  const columns = order ? order.map((id) => baseColumns.find((c) => c.id === id)!) : baseColumns
  // The first column names the row, so it stays first; unlabeled ones hold buttons.
  const canMove = (c: TableColumn<T>) => c.id !== baseColumns[0].id && c.label !== ''
  const canDrag = (c: TableColumn<T>) => canMove(c) || c.group !== undefined
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0])
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())

  // The page belongs to one view of the list: change the view and it is page 1 again.
  const view = JSON.stringify([activeTab, filters.map((f) => f.value), query, sort, grouping, pageSize])
  const [position, setPosition] = useState({ view, page: 1 })

  const found = query.trim() ? rows.filter((r) => matches(searchText(r), query)) : rows
  const sortValue = sort && columns.find((c) => c.id === sort.id)?.sort
  const sorted = sortValue
    ? [...found].sort((a, b) => compareCells(sortValue(a), sortValue(b), sort.dir))
    : found

  const groupable = columns.filter((c) => c.group)
  // Contratos swaps columns between tabs: ignore groups the current ones don't have.
  const levels = grouping.flatMap((g) => {
    const column = groupable.find((c) => c.id === g.id)
    return column?.group ? [{ ...g, label: column.group, sort: column.sort }] : []
  })
  const grouped = groupRows(sorted, levels, collapsed)
  const shownColumns = columns.filter((c) => c.keepWhenGrouped || !levels.some((l) => l.id === c.id))
  const columnLabel = (id: string) => columns.find((c) => c.id === id)?.label
  const allCollapsed =
    grouped.groups.size > 0 && Array.from(grouped.groups.values()).every((g) => g.depth > 0 || collapsed.has(g.key))

  // Group headers count as lines, as in any grouped list.
  const pageCount = Math.max(1, Math.ceil(grouped.lines.length / pageSize))
  const page = position.view === view ? Math.min(position.page, pageCount) : 1
  const slice = grouped.lines.slice((page - 1) * pageSize, page * pageSize)
  // A page that starts inside a group repeats the headers above it.
  const pageLines = [
    ...(slice[0]?.parents ?? []).map((key) => ({ ...grouped.groups.get(key)!, continued: true })),
    ...slice.map((line) => (line.kind === 'group' ? { ...line, continued: false } : line)),
  ]
  const pageRows = slice.flatMap((line) => (line.kind === 'row' ? [line.row] : []))

  // First visit gets the full entrance; coming back just settles.
  const [quick] = useState(() => entered.has(title))
  const tabsRef = useTabSlide(activeTab)
  // A new tab, filter or sort remounts the rows so they swap in, as in Vencimientos.
  const rowsKey = JSON.stringify([activeTab, filters.map((f) => f.value), sort])
  const [firstRowsKey] = useState(rowsKey)
  // Once arrived, rows that appear later use the short swap instead of the entrance.
  const [settled, setSettled] = useState(false)
  if (!settled && rowsKey !== firstRowsKey) setSettled(true)
  useEffect(() => {
    entered.add(title)
    const timer = setTimeout(() => setSettled(true), ENTER_DONE)
    return () => clearTimeout(timer)
  }, [title])
  const enterRow = (i: number) => ({ ['--d' as string]: `${ENTER.rows}ms`, ['--i' as string]: i })

  const goTo = (next: number) => setPosition({ view, page: next })

  // Rows hidden by a tab, filter or search don't count as selected.
  const selectedRows = grouped.rows.filter((r) => selected.has(r.id))
  const selectedOnPage = pageRows.filter((r) => selected.has(r.id)).length
  const allOnPage = pageRows.length > 0 && selectedOnPage === pageRows.length

  const select = (ids: string[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })

  // Ascending, descending, then back to the page's own order.
  const toggleSort = (id: string) =>
    setSort((s) => (s?.id !== id ? { id, dir: 1 } : s.dir === 1 ? { id, dir: -1 } : null))

  /** Adds a group, or moves it, before another one or at the end. */
  const groupBy = (id: string, before?: string) => {
    if (id === before) return
    setGrouping((prev) => {
      const entry = prev.find((g) => g.id === id) ?? { id, dir: 1 as Dir }
      const rest = prev.filter((g) => g.id !== id)
      const at = before ? rest.findIndex((g) => g.id === before) : -1
      return at < 0 ? [...rest, entry] : [...rest.slice(0, at), entry, ...rest.slice(at)]
    })
  }
  const ungroup = (id: string) => setGrouping((prev) => prev.filter((g) => g.id !== id))

  const toggleGroup = (line: GroupLine) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (!next.delete(line.key)) next.add(line.key)
      return next
    })
    // Closing a group from a later page: go back to where its header is.
    goTo(Math.floor(grouped.lines.findIndex((l) => l.kind === 'group' && l.key === line.key) / pageSize) + 1)
  }

  const moveColumn = (id: string, target: string, after: boolean) => {
    if (id === target) return
    const ids = columns.map((c) => c.id).filter((c) => c !== id)
    ids.splice(ids.indexOf(target) + (after ? 1 : 0), 0, id)
    setOrders((prev) => ({ ...prev, [columnSet]: ids }))
    setAnnouncement(`${columnLabel(id)} ${after ? 'después' : 'antes'} de ${columnLabel(target)}`)
  }
  const customOrder = order !== undefined && order.join() !== columnSet

  /** Shift + ← or → on a header moves its column past the next one on screen. */
  const onHeaderKeyDown = (e: React.KeyboardEvent<HTMLElement>, id: string) => {
    if (!e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    e.preventDefault()
    const after = e.key === 'ArrowRight'
    const button = e.target as HTMLElement
    const step = (el: Element | null) => (after ? el?.nextElementSibling : el?.previousElementSibling) ?? null
    let next = step(e.currentTarget)
    // Skip columns hidden at this window width.
    while (next instanceof HTMLElement && next.offsetParent === null) next = step(next)
    const target = next instanceof HTMLElement ? next.dataset.column : undefined
    if (!target) return
    moveColumn(id, target, after)
    // Moving the cell in the page drops its focus.
    requestAnimationFrame(() => button.focus())
  }

  const headerProps = (id: string) => ({
    'data-column': id,
    title: 'Arrastra para mover la columna (o Mayús + ← →)',
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => onHeaderKeyDown(e, id),
    onDragOver: (e: React.DragEvent<HTMLElement>) => {
      // The first column can be dragged to the group panel, but not to another place.
      if (!dragging || dragging.id === baseColumns[0].id) return
      e.preventDefault()
      const { left, width } = e.currentTarget.getBoundingClientRect()
      const after = e.clientX > left + width / 2
      setDropSpot((prev) => (prev?.id === id && prev.after === after ? prev : { id, after }))
    },
    onDragLeave: (e: React.DragEvent<HTMLElement>) => {
      // Not when moving between the header's own text and padding.
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropSpot(null)
    },
    onDrop: (e: React.DragEvent<HTMLElement>) => {
      if (!dragging || dragging.id === baseColumns[0].id) return
      e.preventDefault()
      const { left, width } = e.currentTarget.getBoundingClientRect()
      if (dragging.from === 'chip') ungroup(dragging.id)
      moveColumn(dragging.id, id, e.clientX > left + width / 2)
      endDrag()
    },
  })

  const endDrag = () => {
    setDragging(null)
    setDropSpot(null)
  }
  const canGroupDragged = dragging !== null && groupable.some((c) => c.id === dragging.id)

  const dragProps = (id: string, from: 'header' | 'chip') => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData('text/plain', columnLabel(id) ?? '')
      e.dataTransfer.effectAllowed = 'move'
      setDragging({ id, from })
    },
    onDragEnd: endDrag,
  })
  const dropProps = (before?: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (canGroupDragged) e.preventDefault()
    },
    onDrop: (e: React.DragEvent) => {
      if (!dragging || !canGroupDragged) return
      e.preventDefault()
      e.stopPropagation()
      groupBy(dragging.id, before)
      endDrag()
    },
  })

  const clearSearch = () => {
    setQuery('')
    searchRef.current?.focus()
  }

  const activeFilters = filters.filter((f) => f.value).length
  const tab = tabs.find((t) => t.id === activeTab)

  return (
    <div className={cn('home-enter w-full space-y-2.5', quick && 'home-quick')}>
      <section className="rounded-[20px] border border-border bg-surface px-6 py-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              className="enter-focus text-[20px] font-semibold tracking-tight text-text-primary"
              style={{ ['--d' as string]: `${ENTER.title}ms` }}
            >
              {title}
            </h2>
            <p
              className="enter-rise mt-1 text-[13.5px] text-text-secondary"
              style={{ ['--d' as string]: `${ENTER.description}ms` }}
            >
              {description}
            </p>
          </div>
          {action}
        </div>
        <nav ref={tabsRef} aria-label={`Filtrar ${title.toLowerCase()}`} className="isolate mt-4 flex flex-wrap gap-1.5">
          {tabs.map((t, i) => {
            const on = t.id === activeTab
            const className = cn(
              'press relative inline-flex h-9 items-center rounded-full border border-border bg-surface px-3.5 text-[13px] font-medium',
              on ? 'text-brand-600' : 'text-text-primary hover:bg-shade/[0.03]'
            )
            const content = (
              <>
                {on ? (
                  <span
                    data-tab-fill
                    aria-hidden
                    className="pointer-events-none absolute -left-px -top-px z-[1] h-9 w-[calc(100%+2px)] rounded-full border border-brand-100 bg-brand-50"
                  />
                ) : null}
                {/* Above the highlight as it passes under the other tabs. */}
                <span className="relative z-[2] inline-flex items-center gap-1.5">
                  {t.label}
                  <span className={cn('tabular-nums', !on && 'text-text-muted')}>
                    <Roll text={String(t.count)} delay={ENTER.counts + Math.min(i, 7) * 45} />
                  </span>
                </span>
              </>
            )
            return t.href ? (
              <Link
                key={t.id}
                data-tab={t.id}
                href={t.href}
                scroll={false}
                aria-current={on ? 'page' : undefined}
                className={className}
              >
                {content}
              </Link>
            ) : (
              <button
                key={t.id}
                data-tab={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => onTabChange?.(t.id)}
                className={className}
              >
                {content}
              </button>
            )
          })}
        </nav>
      </section>

      <section
        className="enter-rise rounded-[20px] border border-border bg-surface px-6 py-4"
        style={{ ['--d' as string]: `${ENTER.table}ms` }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="mr-auto text-[14px] max-lg:w-full font-semibold text-text-primary" aria-live="polite">
            {tab?.label ?? title}{' '}
            <span className="font-medium tabular-nums text-text-muted">{sorted.length}</span>
          </h3>
          <div className="relative min-w-[140px] max-w-[240px] flex-1 max-lg:max-w-none">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
              strokeWidth={1.8}
              aria-hidden
            />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={`Buscar en ${title.toLowerCase()}`}
              placeholder="Buscar"
              className={cn(
                'h-9 w-full rounded-lg border-0 bg-shade/[0.035] py-0 pl-9 pr-9 text-[13.5px] text-text-primary placeholder:text-text-muted [&::-webkit-search-cancel-button]:hidden',
                inputFocus
              )}
            />
            {query ? (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={clearSearch}
                className="absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-shade/[0.06] hover:text-text-primary"
              >
                <X className="size-3.5" strokeWidth={2} aria-hidden />
              </button>
            ) : null}
          </div>
          {filters.length > 0 ? (
            <DropdownMenu>
              <DropdownMenuTrigger className={controlClass}>
                <ListFilter className="size-4 text-text-muted" strokeWidth={1.8} aria-hidden />
                Filtros
                {activeFilters > 0 ? (
                  <span className="rounded-full bg-brand-50 px-1.5 text-[12px] tabular-nums text-brand-600">
                    {activeFilters}
                  </span>
                ) : null}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-[min(420px,var(--available-height))] bg-surface">
                {filters.map((f) => (
                  <DropdownMenuGroup key={f.label}>
                    <DropdownMenuLabel>{f.label}</DropdownMenuLabel>
                    <DropdownMenuRadioGroup value={f.value} onValueChange={(v) => f.onChange(String(v))}>
                      {[{ value: '', label: f.allLabel }, ...f.options].map((o) => (
                        <DropdownMenuRadioItem key={o.value} value={o.value} className={menuItemClass}>
                          {o.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuGroup>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          <button
            type="button"
            disabled={sorted.length === 0}
            onClick={() =>
              downloadCsv(exportName, exportColumns, selectedRows.length > 0 ? selectedRows : grouped.rows)
            }
            className={controlClass}
          >
            <Download className="size-4 text-text-muted" strokeWidth={1.8} aria-hidden />
            {selectedRows.length > 0 ? `Exportar (${selectedRows.length})` : 'Exportar'}
          </button>
        </div>

        {sorted.length === 0 ? (
          <div className="px-4 py-14 text-center text-[13.5px] text-text-secondary">
            {query.trim() && rows.length > 0 ? (
              <>
                <p className="break-words">Sin resultados para “{query.trim()}”.</p>
                <button type="button" onClick={clearSearch} className={cn(controlClass, 'mt-4')}>
                  Limpiar búsqueda
                </button>
              </>
            ) : (
              empty
            )}
          </div>
        ) : (
          <>
            {groupable.length > 0 ? (
              <div
                role="group"
                aria-label="Agrupar filas"
                {...dropProps()}
                className={cn(
                  'mt-3.5 flex min-h-11 flex-wrap items-center gap-1.5 rounded-lg border border-dashed px-1.5 py-1 transition-colors',
                  canGroupDragged ? 'border-brand-500 bg-brand-50' : 'border-border'
                )}
              >
                <DropdownMenu>
                  <DropdownMenuTrigger className="inline-flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] font-medium text-text-primary transition-colors hover:bg-shade/[0.04]">
                    <Layers className="size-4 text-text-muted" strokeWidth={1.8} aria-hidden />
                    Agrupar
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="min-w-48 bg-surface">
                    {groupable.map((c) => (
                      <DropdownMenuCheckboxItem
                        key={c.id}
                        checked={levels.some((l) => l.id === c.id)}
                        onCheckedChange={(on) => (on ? groupBy(c.id) : ungroup(c.id))}
                        className={menuItemClass}
                      >
                        {c.label}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                {levels.map((l) => {
                  const DirIcon = l.dir === 1 ? ArrowUp : ArrowDown
                  return (
                    <span
                      key={l.id}
                      {...dragProps(l.id, 'chip')}
                      {...dropProps(l.id)}
                      className="inline-flex h-8 cursor-grab items-center rounded-lg border border-border bg-surface text-[13px] text-text-primary active:cursor-grabbing"
                    >
                      <button
                        type="button"
                        aria-label={`${columnLabel(l.id)}, orden ${l.dir === 1 ? 'ascendente' : 'descendente'}. Invertir orden`}
                        onClick={() =>
                          setGrouping((prev) =>
                            prev.map((g) => (g.id === l.id ? { ...g, dir: g.dir === 1 ? -1 : 1 } : g))
                          )
                        }
                        className="inline-flex h-full items-center gap-1.5 rounded-l-lg pl-2.5 pr-1.5 font-medium hover:bg-shade/[0.03]"
                      >
                        {columnLabel(l.id)}
                        <DirIcon className="size-3.5 text-text-muted" strokeWidth={2} aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={`Dejar de agrupar por ${columnLabel(l.id)}`}
                        onClick={() => ungroup(l.id)}
                        className="flex h-full w-7 items-center justify-center rounded-r-lg text-text-muted hover:bg-shade/[0.03] hover:text-text-primary"
                      >
                        <X className="size-3.5" strokeWidth={2} aria-hidden />
                      </button>
                    </span>
                  )
                })}
                {levels.length === 0 ? (
                  <p className="text-[13px] text-text-muted max-md:hidden">
                    Arrastra aquí el encabezado de una columna
                  </p>
                ) : null}
                <div className="ml-auto flex flex-wrap">
                  {customOrder ? (
                    <button
                      type="button"
                      onClick={() => {
                        setOrders((prev) => ({ ...prev, [columnSet]: baseColumns.map((c) => c.id) }))
                        setAnnouncement('Columnas en su orden original')
                      }}
                      className={panelActionClass}
                    >
                      Restablecer columnas
                    </button>
                  ) : null}
                  {levels.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setCollapsed(new Set(allCollapsed ? [] : Array.from(grouped.groups.keys())))}
                      className={panelActionClass}
                    >
                      {allCollapsed ? 'Expandir todo' : 'Contraer todo'}
                    </button>
                  ) : null}
                </div>
                <p role="status" className="sr-only">
                  {announcement}
                </p>
              </div>
            ) : null}
            <div className="-mx-1 mt-2.5 overflow-x-auto overflow-y-hidden px-1">
              <IconActions>
              <table className={cn('w-full border-separate border-spacing-0 text-left', tableClassName)}>
                <caption className="sr-only">{title}</caption>
                <thead>
                  <tr className="text-[12px] text-text-muted [&>th]:h-9 [&>th]:bg-shade/[0.025] [&>th]:font-medium">
                    <th scope="col" className="w-10 rounded-l-lg pl-2.5">
                      <input
                        type="checkbox"
                        aria-label="Seleccionar las filas de esta página"
                        checked={allOnPage}
                        ref={(el) => {
                          if (el) el.indeterminate = selectedOnPage > 0 && !allOnPage
                        }}
                        onChange={() => select(pageRows.map((r) => r.id), !allOnPage)}
                        className={checkboxClass}
                      />
                    </th>
                    {shownColumns.map((c) => {
                      const dir = sort?.id === c.id ? sort.dir : null
                      const SortIcon = dir === 1 ? ChevronUp : dir === -1 ? ChevronDown : ChevronsUpDown
                      return (
                        <th
                          key={c.id}
                          scope="col"
                          title={canDrag(c) ? 'Arrastra a Agrupar' : undefined}
                          {...(canDrag(c) ? dragProps(c.id, 'header') : null)}
                          {...(canMove(c) ? headerProps(c.id) : null)}
                          aria-sort={dir === 1 ? 'ascending' : dir === -1 ? 'descending' : undefined}
                          className={cn(
                            'whitespace-nowrap px-3',
                            canDrag(c) && 'cursor-grab active:cursor-grabbing',
                            dragging?.from === 'header' && dragging.id === c.id && 'opacity-40',
                            // Line where the column will land.
                            dropSpot?.id === c.id &&
                              dragging?.id !== c.id &&
                              (dropSpot.after
                                ? 'shadow-[inset_-2px_0_0_rgb(var(--brand-600))]'
                                : 'shadow-[inset_2px_0_0_rgb(var(--brand-600))]'),
                            c.columnClassName
                          )}
                        >
                          {c.sort ? (
                            <button
                              type="button"
                              onClick={() => toggleSort(c.id)}
                              className={cn(
                                'inline-flex items-center gap-1 transition-colors hover:text-text-primary',
                                dir && 'text-text-primary'
                              )}
                            >
                              {c.label}
                              <SortIcon className="size-3" strokeWidth={2} aria-hidden />
                            </button>
                          ) : (
                            c.label
                          )}
                        </th>
                      )
                    })}
                    <th scope="col" className="w-px rounded-r-lg px-1.5">
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody key={rowsKey} className={settled ? 'queue-swap' : undefined}>
                  {pageLines.map((line, i) => {
                    if (line.kind === 'group') {
                      const open = !collapsed.has(line.key)
                      return (
                        <tr
                          key={line.key}
                          style={enterRow(i)}
                          className="enter-row bg-shade/[0.02] text-[13px] [&>td]:h-10 [&>td]:border-b [&>td]:border-border"
                        >
                          {/* The label runs over the empty cells, so it never widens a column. */}
                          <td colSpan={2} className="max-w-0 whitespace-nowrap">
                            <button
                              type="button"
                              aria-expanded={open}
                              onClick={() => toggleGroup(line)}
                              style={{ marginLeft: 6 + line.depth * 20 }}
                              className="inline-flex h-8 items-center gap-2 rounded-lg px-1.5 text-text-secondary transition-colors hover:bg-shade/[0.04]"
                            >
                              <ChevronRight
                                className={cn('size-4 text-text-muted transition-transform motion-reduce:transition-none', open && 'rotate-90')}
                                strokeWidth={2}
                                aria-hidden
                              />
                              <span>
                                {columnLabel(line.columnId)}:{' '}
                                <span className="font-semibold text-text-primary">{line.label}</span>
                              </span>
                              <span className="tabular-nums text-text-muted">{line.count}</span>
                              {line.continued ? <span className="text-[12px] text-text-muted">continúa</span> : null}
                            </button>
                          </td>
                          {shownColumns.slice(1).map((c) => (
                            <td key={c.id} className={c.columnClassName} />
                          ))}
                          <td />
                        </tr>
                      )
                    }
                    const { row } = line
                    const on = selected.has(row.id)
                    return (
                      <tr
                        key={row.id}
                        style={enterRow(i)}
                        className={cn(
                          'home-row enter-row text-[13.5px] text-text-secondary transition-colors [&>td]:h-[58px] [&>td]:border-b [&>td]:border-border',
                          on ? 'bg-brand-50/60' : 'hover:bg-shade/[0.015]'
                        )}
                      >
                        <td className="pl-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Seleccionar ${rowLabel(row)}`}
                            checked={on}
                            onChange={() => select([row.id], !on)}
                            className={checkboxClass}
                          />
                        </td>
                        {shownColumns.map((c) => (
                          <td key={c.id} className={cn('px-3', c.columnClassName, c.className)}>
                            {c.cell(row)}
                          </td>
                        ))}
                        <td className="px-1.5">
                          <div className="flex items-center justify-center gap-0.5">
                            {rowActions(row).map((a) => (
                              <IconAction key={a.label} action={a} subject={rowLabel(row)} />
                            ))}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              </IconActions>
            </div>

            <div className="mt-3.5 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <label className="relative inline-flex items-center justify-self-start">
                <span className="sr-only">Filas por página</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className={cn(controlClass, 'appearance-none bg-none py-0 pr-8', inputFocus)}
                >
                  {PAGE_SIZES.map((n) => (
                    <option key={n} value={n}>
                      {n} por página
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 size-3.5 text-text-muted"
                  strokeWidth={2}
                  aria-hidden
                />
              </label>
              {pageCount > 1 ? (
                <>
                  <nav aria-label="Páginas" className="flex items-center gap-0.5">
                    {pageList(page, pageCount).map((n, i) =>
                      n === null ? (
                        <span key={`gap-${i}`} className="w-6 text-center text-[13px] text-text-muted">
                          …
                        </span>
                      ) : (
                        <button
                          key={n}
                          type="button"
                          aria-label={`Página ${n}`}
                          aria-current={n === page ? 'page' : undefined}
                          onClick={() => goTo(n)}
                          className={cn(
                            'h-9 min-w-9 rounded-lg px-2 text-[13px] tabular-nums transition-colors',
                            n === page
                              ? 'bg-shade/[0.04] font-medium text-text-primary'
                              : 'text-text-secondary hover:bg-shade/[0.03]'
                          )}
                        >
                          {n}
                        </button>
                      )
                    )}
                  </nav>
                  <div className="flex gap-2 justify-self-end">
                    {page > 1 ? (
                      <button type="button" onClick={() => goTo(page - 1)} className={controlClass}>
                        Anterior
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={page === pageCount}
                      onClick={() => goTo(page + 1)}
                      className={controlClass}
                    >
                      Siguiente
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </>
        )}
      </section>
    </div>
  )
}

/** First column: thumbnail, name and a second line. */
export function TableIdentity({
  thumb,
  title,
  subtitle,
  href,
}: {
  thumb: React.ReactNode
  title: string
  subtitle?: string | null
  href?: string
}) {
  const titleClass = 'block truncate text-[13.5px] font-semibold text-text-primary'
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden
        data-thumb
        className={cn(
          'relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-shade/[0.045] text-[12px] font-semibold text-text-secondary',
          // Answers the pointer only where the name opens something.
          href && 'home-row-icon'
        )}
      >
        {thumb}
      </span>
      <div className="min-w-0">
        {href ? (
          <Link href={href} className={cn(titleClass, 'rounded hover:underline hover:underline-offset-4')}>
            {title}
          </Link>
        ) : (
          <p className={titleClass}>{title}</p>
        )}
        {subtitle ? <p className="truncate text-[12.5px] text-text-muted">{subtitle}</p> : null}
      </div>
    </div>
  )
}

/** Outlined chip; only the dot carries the status color. */
export function TableStatus({ dot, dashed, children }: { dot: string; dashed?: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-surface px-2 text-[12px] font-medium text-text-primary',
        dashed && 'border-dashed'
      )}
    >
      <span className={cn('size-1.5 rounded-full', dot)} aria-hidden />
      {children}
    </span>
  )
}
