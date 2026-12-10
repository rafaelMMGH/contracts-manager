'use client'

import { firstLetter } from '@/lib/tableGroups'
import { useRouter } from 'next/navigation'
import { Eye, FilePlus2, FileText, Home, Plus } from 'lucide-react'
import Link from 'next/link'
import TablePage, {
  TableIdentity,
  TableStatus,
  type TableTab,
} from '@/components/desktop/TablePage'
import { CONTRACT_STATE_LABEL, CONTRACT_STATE_STYLE } from '@/lib/contractStates'
import type { ContractRow, OrphanHouse } from '@/lib/contractsIndex'
import { openContractPdf } from '@/lib/openContractPdf'
import { cn, initials } from '@/lib/utils'

const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })
// Contract dates are stored at UTC midnight; format them in UTC so the day doesn't shift.
const date = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const month = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const isoDay = (d: Date) => d.toISOString().slice(0, 10)

function dueText(r: ContractRow) {
  if (r.moveOut)
    return r.moveOut <= r.start
      ? 'cancelado antes de empezar'
      : `${r.state === 'terminado' ? 'salió' : 'sale'} ${date.format(r.moveOut)}`
  if (r.state === 'proximo' || r.state === 'borrador') return `inicia ${date.format(r.start)}`
  if (r.state === 'sinRenovar') return `hace ${Math.max(1, -r.days)} d`
  if (r.state !== 'vigente' || r.days > 60) return null
  return r.days <= 0 ? 'hoy' : `en ${r.days} d`
}

function dueTone(r: ContractRow) {
  if (r.band === 'expired' || r.band === 'd15') return 'text-crit'
  if (r.band === 'd30') return 'text-warn'
  return 'text-text-muted'
}

type Props = {
  description: React.ReactNode
  tabs: TableTab[]
  activeTab: string
  /** null unless the "Sin contrato" tab is open. */
  orphans: OrphanHouse[] | null
  rows: ContractRow[]
  owners: { id: string; name: string }[]
  owner: string
  /** /contracts with the current tab and no owner. */
  baseHref: string
  empty: string
}

export default function ContractsTable({
  description,
  tabs,
  activeTab,
  orphans,
  rows,
  owners,
  owner,
  baseHref,
  empty,
}: Props) {
  const router = useRouter()

  const shared = {
    title: 'Contratos',
    description,
    tabs,
    activeTab,
    empty,
    // Phones keep every column and scroll; from md up, columns hide as the window narrows.
    tableClassName: 'min-w-[820px] md:min-w-[400px] md:max-lg:[&_[data-thumb]]:hidden',
    // The owner stays in the URL, next to the tab, so links to a filtered list work.
    filters: [
      {
        label: 'Propietario',
        value: owner,
        allLabel: 'Todos los propietarios',
        options: owners.map((o) => ({ value: o.id, label: o.name })),
        onChange: (id: string) => {
          const url = new URL(baseHref, window.location.origin)
          if (id) url.searchParams.set('propietario', id)
          router.replace(url.pathname + url.search, { scroll: false })
        },
      },
    ],
  }

  if (orphans) {
    return (
      <TablePage
        {...shared}
        rows={orphans}
        rowLabel={(h) => h.name}
        searchText={(h) => `${h.name} ${h.owner}`}
        columns={[
          {
            id: 'house',
            label: 'Inmueble',
            sort: (h) => h.name,
            group: (h) => firstLetter(h.name),
            keepWhenGrouped: true,
            className: 'w-[42%] max-w-0 max-lg:w-full',
            cell: (h) => (
              <TableIdentity
                thumb={<Home className="size-4" strokeWidth={1.8} />}
                title={h.name}
                subtitle="Rentado sin contrato"
                href={`/houses/${h.id}`}
              />
            ),
          },
          {
            id: 'owner',
            label: 'Propietario',
            sort: (h) => h.owner,
            group: (h) => h.owner,
            className: 'w-[24%] max-w-0 truncate',
            columnClassName: 'md:max-lg:hidden',
            cell: (h) => h.owner,
          },
          {
            id: 'create',
            label: '',
            className: 'whitespace-nowrap text-right',
            cell: (h) => (
              <Link href={`/houses/${h.id}?contrato=nuevo`} className="btn-primary h-8">
                <Plus className="size-4" strokeWidth={2} aria-hidden />
                Crear contrato
              </Link>
            ),
          },
        ]}
        rowActions={(h) => [
          { label: 'Ver inmueble', icon: Eye, onSelect: () => router.push(`/houses/${h.id}`) },
          { label: 'Crear contrato', icon: FilePlus2, onSelect: () => router.push(`/houses/${h.id}?contrato=nuevo`) },
        ]}
        exportName="inmuebles-sin-contrato"
        exportColumns={[
          ['Inmueble', (h) => h.name],
          ['Propietario', (h) => h.owner],
        ]}
      />
    )
  }

  return (
    <TablePage
      {...shared}
      rows={rows}
      rowLabel={(r) => `contrato de ${r.tenant}`}
      searchText={(r) => `${r.tenant} ${r.house} ${r.owner}`}
      columns={[
        {
          id: 'tenant',
          label: 'Inquilino',
          sort: (r) => r.tenant,
          group: (r) => r.tenant,
          keepWhenGrouped: true,
          className: 'w-[32%] max-w-0 max-lg:w-full',
          cell: (r) => (
            <TableIdentity
              thumb={initials(r.tenant)}
              title={r.tenant}
              subtitle={r.house}
              href={`/houses/${r.houseId}`}
            />
          ),
        },
        {
          id: 'state',
          label: 'Estado',
          sort: (r) => CONTRACT_STATE_LABEL[r.state],
          group: (r) => CONTRACT_STATE_LABEL[r.state],
          cell: (r) => (
            <TableStatus dot={CONTRACT_STATE_STYLE[r.state].dot} dashed={r.state === 'borrador'}>
              {CONTRACT_STATE_LABEL[r.state]}
            </TableStatus>
          ),
        },
        {
          id: 'owner',
          label: 'Propietario',
          sort: (r) => r.owner,
          group: (r) => r.owner,
          className: 'w-[18%] max-w-0 truncate',
          columnClassName: 'md:max-xl:hidden',
          cell: (r) => r.owner,
        },
        {
          id: 'rent',
          label: 'Renta',
          sort: (r) => r.rent,
          className: 'tabular-nums text-text-primary',
          columnClassName: 'md:max-lg:hidden',
          cell: (r) => money.format(r.rent),
        },
        {
          id: 'payDay',
          label: 'Día de pago',
          sort: (r) => r.payDay,
          group: (r) => String(r.payDay),
          className: 'tabular-nums',
          columnClassName: 'md:max-[1119px]:hidden',
          cell: (r) => r.payDay,
        },
        {
          id: 'expiration',
          label: 'Vence',
          sort: (r) => r.expiration.getTime(),
          group: (r) => month.format(r.expiration),
          keepWhenGrouped: true,
          className: 'whitespace-nowrap tabular-nums',
          cell: (r) => {
            const due = dueText(r)
            return (
              <>
                {date.format(r.expiration)}
                {due ? <p className={cn('text-[12.5px] md:whitespace-normal', dueTone(r))}>{due}</p> : null}
              </>
            )
          },
        },
      ]}
      rowActions={(r) => [
        { label: 'Ver inmueble', icon: Eye, onSelect: () => router.push(`/houses/${r.houseId}`) },
        { label: 'Ver PDF', icon: FileText, onSelect: () => openContractPdf(r.id) },
      ]}
      exportName="contratos"
      exportColumns={[
        ['Inquilino', (r) => r.tenant],
        ['Inmueble', (r) => r.house],
        ['Propietario', (r) => r.owner],
        ['Estado', (r) => CONTRACT_STATE_LABEL[r.state]],
        ['Renta', (r) => r.rent],
        ['Día de pago', (r) => r.payDay],
        ['Inicio', (r) => isoDay(r.start)],
        ['Vence', (r) => isoDay(r.expiration)],
        ['Salida', (r) => (r.moveOut ? isoDay(r.moveOut) : '')],
      ]}
    />
  )
}
