export type Cell = string | number | null | undefined
export type Dir = 1 | -1

const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

/** Spanish order, numbers as numbers; empty values go last either way. */
export function compareCells(a: Cell, b: Cell, dir: Dir) {
  const noA = a == null || a === ''
  const noB = b == null || b === ''
  if (noA || noB) return Number(noA) - Number(noB)
  if (typeof a === 'number' && typeof b === 'number') return (a - b) * dir
  return collator.compare(String(a), String(b)) * dir
}

/** Groups names that rarely repeat: "Álvaro" → A, "Ñandú" → Ñ, "12 de Octubre" → 0–9. */
export function firstLetter(name: string) {
  // Drops accents and the diaeresis, but not the tilde: Ñ is its own letter.
  const plain = name.trim().normalize('NFD').replace(/[\u0300\u0301\u0308]/g, '').normalize('NFC')
  const first = (plain.match(/[a-zñ0-9]/i)?.[0] ?? '#').toUpperCase()
  return /\d/.test(first) ? '0–9' : first
}

export type GroupLevel<T> = {
  id: string
  dir: Dir
  /** The group a row falls in, as shown to people. */
  label: (row: T) => string
  /** Orders the groups; any row of a group stands for it. */
  sort?: (row: T) => Cell
}

export type GroupLine = {
  kind: 'group'
  key: string
  columnId: string
  label: string
  count: number
  depth: number
  /** Keys of the groups around this one, outermost first. */
  parents: string[]
}
export type RowLine<T> = { kind: 'row'; row: T; parents: string[] }
export type TableLine<T> = GroupLine | RowLine<T>

/**
 * Rows as the lines the table shows: group headers, each followed by its rows
 * unless it is collapsed. Rows keep the order they come in. `groups` has every
 * header by key and `rows` every row in display order, collapsed ones included.
 */
export function groupRows<T>(rows: T[], levels: GroupLevel<T>[], collapsed: ReadonlySet<string>) {
  const lines: TableLine<T>[] = []
  const groups = new Map<string, GroupLine>()
  const ordered: T[] = []

  const walk = (subset: T[], depth: number, parents: string[], path: string[], visible: boolean) => {
    const level = levels[depth]
    if (!level) {
      for (const row of subset) {
        ordered.push(row)
        if (visible) lines.push({ kind: 'row', row, parents })
      }
      return
    }
    const byLabel = new Map<string, T[]>()
    for (const row of subset) {
      const label = level.label(row)
      const members = byLabel.get(label)
      if (members) members.push(row)
      else byLabel.set(label, [row])
    }
    const value = level.sort ?? level.label
    const sorted = Array.from(byLabel).sort(([, a], [, b]) => compareCells(value(a[0]), value(b[0]), level.dir))
    for (const [label, members] of sorted) {
      const nextPath = [...path, level.id, label]
      const key = JSON.stringify(nextPath)
      const line: GroupLine = { kind: 'group', key, columnId: level.id, label, count: members.length, depth, parents }
      groups.set(key, line)
      if (visible) lines.push(line)
      walk(members, depth + 1, [...parents, key], nextPath, visible && !collapsed.has(key))
    }
  }
  walk(rows, 0, [], [], true)

  return { lines, groups, rows: ordered }
}
