import { describe, expect, it } from 'vitest'
import { firstLetter, groupRows, type GroupLevel, type TableLine } from './tableGroups'

type Row = { id: string; owner: string; n: number | null }
const rows: Row[] = [
  { id: 'a', owner: 'Óscar', n: 2 },
  { id: 'b', owner: 'Ana', n: 10 },
  { id: 'c', owner: 'Óscar', n: null },
  { id: 'd', owner: 'Ana', n: 2 },
]
const owner: GroupLevel<Row> = { id: 'owner', dir: 1, label: (r) => r.owner }
const n: GroupLevel<Row> = { id: 'n', dir: 1, label: (r) => String(r.n ?? 'Sin número'), sort: (r) => r.n }
const show = (lines: TableLine<Row>[]) =>
  lines.map((l) => (l.kind === 'row' ? l.row.id : `${'>'.repeat(l.depth + 1)}${l.label}:${l.count}`))

describe('groupRows', () => {
  it('leaves rows alone without groups', () => {
    expect(show(groupRows(rows, [], new Set()).lines)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('orders groups and keeps the row order inside them', () => {
    expect(show(groupRows(rows, [owner], new Set()).lines)).toEqual(['>Ana:2', 'b', 'd', '>Óscar:2', 'a', 'c'])
  })

  it('puts the empty group last in both directions', () => {
    const labels = (dir: 1 | -1) =>
      Array.from(groupRows(rows, [{ ...n, dir }], new Set()).groups.values()).map((g) => g.label)
    expect(labels(1)).toEqual(['2', '10', 'Sin número'])
    expect(labels(-1)).toEqual(['10', '2', 'Sin número'])
  })

  it('nests levels, and collapsing hides lines but not rows', () => {
    const all = groupRows(rows, [owner, n], new Set())
    expect(show(all.lines)).toEqual([
      '>Ana:2', '>>2:1', 'd', '>>10:1', 'b', '>Óscar:2', '>>2:1', 'a', '>>Sin número:1', 'c',
    ])
    const ana = Array.from(all.groups.values())[0].key
    const closed = groupRows(rows, [owner, n], new Set([ana]))
    expect(show(closed.lines).slice(0, 2)).toEqual(['>Ana:2', '>Óscar:2'])
    expect(closed.rows).toHaveLength(4)
  })
})

describe('firstLetter', () => {
  it('ignores accents, case and leading punctuation, and keeps Ñ', () => {
    expect(['Álvaro', 'ana', 'Ñandú', '“Casa”', '12 de Octubre', ' óscar', ''].map(firstLetter)).toEqual([
      'A', 'A', 'Ñ', 'C', '0–9', 'O', '#',
    ])
  })
})
