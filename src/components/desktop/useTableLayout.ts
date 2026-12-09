'use client'

import { useCallback, useSyncExternalStore } from 'react'
import type { Dir } from '@/lib/tableGroups'

type Grouping = { id: string; dir: Dir }[]
/** Column ids in the chosen order, keyed by the table's original order. */
type Orders = Record<string, string[]>
type Layout = { grouping: Grouping; orders: Orders }

const EMPTY: Layout = { grouping: [], orders: {} }
const storageKey = (table: string) => `table-layout:${table}`

// One copy per page load: the table reads it on every render, and it still
// works for the visit when the browser blocks storage.
const cache = new Map<string, Layout>()
const listeners = new Set<() => void>()

/** Storage can hold anything, including a layout from an older version of the app. */
function parse(raw: string | null): Layout {
  const data = raw ? JSON.parse(raw) : null
  const grouping: Grouping = []
  for (const g of Array.isArray(data?.grouping) ? data.grouping : []) {
    if (typeof g?.id === 'string' && !grouping.some((x) => x.id === g.id))
      grouping.push({ id: g.id, dir: g.dir === -1 ? -1 : 1 })
  }
  const orders: Orders = {}
  for (const [columns, order] of Object.entries(data?.orders ?? {})) {
    // Only a reshuffle of exactly those columns is usable.
    if (Array.isArray(order) && [...order].sort().join() === columns.split(',').sort().join())
      orders[columns] = order
  }
  return { grouping, orders }
}

function read(table: string): Layout {
  let layout = cache.get(table)
  if (!layout) {
    try {
      layout = parse(localStorage.getItem(storageKey(table)))
    } catch {
      layout = EMPTY
    }
    cache.set(table, layout)
  }
  return layout
}

function write(table: string, layout: Layout) {
  cache.set(table, layout)
  try {
    localStorage.setItem(storageKey(table), JSON.stringify(layout))
  } catch {
    /* blocked or full: the layout lasts until the page reloads */
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** A table's groups and column order, remembered in this browser. */
export function useTableLayout(table: string) {
  const layout = useSyncExternalStore(
    subscribe,
    () => read(table),
    () => EMPTY
  )
  const setGrouping = useCallback(
    (update: (prev: Grouping) => Grouping) => {
      const prev = read(table)
      write(table, { ...prev, grouping: update(prev.grouping) })
    },
    [table]
  )
  const setOrders = useCallback(
    (update: (prev: Orders) => Orders) => {
      const prev = read(table)
      write(table, { ...prev, orders: update(prev.orders) })
    },
    [table]
  )
  return { ...layout, setGrouping, setOrders }
}
