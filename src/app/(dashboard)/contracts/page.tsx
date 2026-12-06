import Link from 'next/link'
import { getServerSession } from 'next-auth'
import { FileText, Plus } from 'lucide-react'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { cn } from '@/lib/utils'
import {
  CONTRACT_BANDS,
  getContractsIndex,
  type ContractBand,
  type ContractRow,
} from '@/lib/contractsIndex'
import { CONTRACT_STATE_LABEL } from '@/lib/contractStates'
import type { LeaseState } from '@/lib/leaseRules'
import OwnerFilter from './OwnerFilter'

type View = 'todos' | 'historial'

const BAND_LABEL: Record<ContractBand, string> = {
  expired: 'Sin renovar',
  d15: '0–15 días',
  d30: '16–30 días',
  d60: '31–60 días',
  orphan: 'Sin contrato',
}

/** Status chips (DESIGN.md › Web shell › status). */
const STATE: Record<LeaseState, { label: string; chip: string; dot: string }> = {
  vigente: { label: CONTRACT_STATE_LABEL.vigente, chip: 'bg-brand-50 text-brand-600', dot: 'bg-brand-500' },
  borrador: { label: CONTRACT_STATE_LABEL.borrador, chip: 'border border-dashed border-border text-text-secondary', dot: 'bg-text-muted' },
  proximo: { label: CONTRACT_STATE_LABEL.proximo, chip: 'bg-black/[0.045] text-text-primary', dot: 'bg-brand-500' },
  sinRenovar: { label: CONTRACT_STATE_LABEL.sinRenovar, chip: 'bg-crit/10 text-crit', dot: 'bg-crit' },
  terminado: { label: CONTRACT_STATE_LABEL.terminado, chip: 'bg-black/[0.045] text-text-secondary', dot: 'bg-text-muted' },
}

const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })
// Contract dates are stored at UTC midnight; format them in UTC so the day doesn't shift.
const date = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function dueText(r: ContractRow) {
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

function href(params: Record<string, string | undefined>) {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v)
  const s = qs.toString()
  return s ? `/contracts?${s}` : '/contracts'
}

const chip = (on: boolean) =>
  cn(
    'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors',
    on ? 'bg-text-primary font-medium text-white' : 'text-text-secondary hover:bg-black/[0.05]'
  )

export default async function ContractsPage({
  searchParams,
}: {
  searchParams: Promise<{ propietario?: string; vence?: string; ver?: string }>
}) {
  const session = await getServerSession(authOptions)
  const userId = session!.user.id
  const sp = await searchParams

  const [{ rows, orphans }, owners] = await Promise.all([
    getContractsIndex(userId),
    prisma.owner.findMany({ where: { userId }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
  ])

  const owner = owners.some((o) => o.id === sp.propietario) ? sp.propietario! : ''
  const band = CONTRACT_BANDS.includes(sp.vence as ContractBand) ? (sp.vence as ContractBand) : null
  const view: View = sp.ver === 'historial' && !band ? 'historial' : 'todos'

  const byOwner = rows.filter((r) => !owner || r.ownerId === owner)
  const orphanRows = orphans.filter((h) => !owner || h.ownerId === owner)
  const current = byOwner.filter((r) => r.state !== 'terminado')
  const counts = Object.fromEntries(
    CONTRACT_BANDS.map((b) => [b, b === 'orphan' ? orphanRows.length : current.filter((r) => r.band === b).length])
  ) as Record<ContractBand, number>

  let shown: ContractRow[]
  if (band && band !== 'orphan') shown = current.filter((r) => r.band === band)
  else if (band === 'orphan') shown = []
  else if (view === 'historial') shown = byOwner.filter((r) => r.state === 'terminado').reverse()
  else
    // Sin renovar first (most overdue first), then by end date.
    shown = [...current].sort((a, b) =>
      (a.state === 'sinRenovar') !== (b.state === 'sinRenovar')
        ? a.state === 'sinRenovar' ? -1 : 1
        : a.expiration.getTime() - b.expiration.getTime()
    )

  const ownerParam = owner || undefined
  const totalCurrent = current.length
  const totalVigentes = current.filter((r) => r.state === 'vigente').length
  const totalLapsed = current.filter((r) => r.state === 'sinRenovar').length
  const totalUpcoming = current.filter((r) => r.state === 'proximo').length
  const totalHistory = byOwner.length - totalCurrent

  return (
    <div className="mx-auto w-full max-w-[1180px] px-1 pb-8 pt-1">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="text-[13.5px] text-text-secondary">
          {totalVigentes} {totalVigentes === 1 ? 'contrato vigente' : 'contratos vigentes'}
          {totalUpcoming > 0 ? ` · ${totalUpcoming} ${totalUpcoming === 1 ? 'próximo' : 'próximos'}` : ''}
          {totalLapsed > 0 ? (
            <span className="text-crit"> · {totalLapsed} sin renovar</span>
          ) : null}
          {owner ? ` · ${owners.find((o) => o.id === owner)?.name}` : ''}
        </p>
        <div className="ml-auto flex items-center gap-2">
          <OwnerFilter owners={owners} value={owner} />
        </div>
      </div>

      <nav aria-label="Filtrar contratos" className="mt-4 flex flex-wrap items-center gap-1">
        <Link
          href={href({ propietario: ownerParam })}
          aria-current={!band && view === 'todos' ? 'page' : undefined}
          className={chip(!band && view === 'todos')}
        >
          Todos <span className="tabular-nums opacity-70">{totalCurrent}</span>
        </Link>
        {CONTRACT_BANDS.map((b) => (
          <Link
            key={b}
            href={href({ propietario: ownerParam, vence: b === band ? undefined : b })}
            aria-current={band === b ? 'page' : undefined}
            className={chip(band === b)}
          >
            {BAND_LABEL[b]} <span className="tabular-nums opacity-70">{counts[b]}</span>
          </Link>
        ))}
        <span className="mx-1 h-4 w-px bg-border" aria-hidden />
        <Link
          href={href({ propietario: ownerParam, ver: 'historial' })}
          aria-current={view === 'historial' ? 'page' : undefined}
          className={chip(view === 'historial')}
        >
          Terminados <span className="tabular-nums opacity-70">{totalHistory}</span>
        </Link>
      </nav>

      <section className="mt-4 overflow-hidden rounded-xl border border-border bg-white">
        {band === 'orphan' ? (
          orphanRows.length === 0 ? (
            <Empty>Todos tus inmuebles rentados tienen contrato.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {orphanRows.map((h) => (
                <li key={h.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <Link href={`/houses/${h.id}`} className="truncate text-[14px] font-medium text-text-primary hover:underline hover:underline-offset-4">
                      {h.name}
                    </Link>
                    <p className="mt-0.5 truncate text-[12.5px] text-text-muted">{h.owner} · rentado sin contrato</p>
                  </div>
                  <Link
                    href={`/houses/${h.id}?contrato=nuevo`}
                    className="btn-primary h-8 shrink-0"
                  >
                    <Plus className="size-4" strokeWidth={2} aria-hidden />
                    Crear contrato
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : shown.length === 0 ? (
          <Empty>
            {band
              ? `Ningún contrato en “${BAND_LABEL[band]}”${owner ? ' para este propietario' : ''}.`
              : view === 'historial'
                ? 'Aún no hay contratos terminados.'
                : owner
                  ? 'Este propietario no tiene contratos vigentes.'
                  : 'Aún no tienes contratos. Crea uno desde un inmueble disponible.'}
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left">
              <caption className="sr-only">Contratos</caption>
              <thead>
                <tr className="border-b border-border text-[12px] text-text-muted">
                  <th scope="col" className="px-4 py-2.5 font-medium">Inquilino</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Inmueble</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Propietario</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Renta</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Día de pago</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Vence</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Estado</th>
                  <th scope="col" className="w-12 px-3 py-2.5"><span className="sr-only">PDF</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shown.map((r) => {
                  const st = STATE[r.state]
                  const due = dueText(r)
                  return (
                    <tr key={r.id} className="text-[13.5px] transition-colors hover:bg-black/[0.02]">
                      <td className="max-w-[220px] px-4 py-3">
                        <Link
                          href={`/houses/${r.houseId}`}
                          className="block truncate rounded font-medium text-text-primary hover:underline hover:underline-offset-4"
                        >
                          {r.tenant}
                        </Link>
                      </td>
                      <td className="max-w-[220px] truncate px-3 py-3 text-text-secondary">{r.house}</td>
                      <td className="max-w-[180px] truncate px-3 py-3 text-text-secondary">{r.owner}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-text-primary">{money.format(r.rent)}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-text-secondary">{r.payDay}</td>
                      <td className="whitespace-nowrap px-3 py-3 tabular-nums text-text-secondary">
                        {date.format(r.expiration)}
                        {due ? <span className={cn('ml-1.5 text-[12.5px]', dueTone(r))}>· {due}</span> : null}
                      </td>
                      <td className="px-3 py-3">
                        <span className={cn('inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[12px] font-medium', st.chip)}>
                          <span className={cn('size-1.5 rounded-full', st.dot)} aria-hidden />
                          {st.label}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <Link
                          href={`/contracts/${r.id}/pdf`}
                          aria-label={`Ver contrato PDF de ${r.tenant}`}
                          className="flex size-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-black/[0.05] hover:text-text-primary"
                        >
                          <FileText className="size-4" strokeWidth={1.8} aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-10 text-center text-[13.5px] text-text-secondary">{children}</p>
}
