import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import {
  CONTRACT_BANDS,
  getContractsIndex,
  type ContractBand,
  type ContractRow,
} from '@/lib/contractsIndex'
import ContractsTable from './ContractsTable'

type View = 'todos' | 'historial'

const BAND_LABEL: Record<ContractBand, string> = {
  expired: 'Sin renovar',
  d15: '0–15 días',
  d30: '16–30 días',
  d60: '31–60 días',
  draft: 'Falta firmar',
  orphan: 'Sin contrato',
}

function href(params: Record<string, string | undefined>) {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v)
  const s = qs.toString()
  return s ? `/contracts?${s}` : '/contracts'
}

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
    CONTRACT_BANDS.map((b) => [b, b === 'orphan' ? orphanRows.length : byOwner.filter((r) => r.band === b).length])
  ) as Record<ContractBand, number>

  let shown: ContractRow[]
  if (band && band !== 'orphan') shown = byOwner.filter((r) => r.band === band)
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

  const tabs = [
    { id: 'todos', label: 'Todos', count: totalCurrent, href: href({ propietario: ownerParam }) },
    ...CONTRACT_BANDS.map((b) => ({
      id: b,
      label: BAND_LABEL[b],
      count: counts[b],
      href: href({ propietario: ownerParam, vence: b === band ? undefined : b }),
    })),
    {
      id: 'historial',
      label: 'Terminados',
      count: totalHistory,
      href: href({ propietario: ownerParam, ver: 'historial' }),
    },
  ]

  return (
    <ContractsTable
      description={
        <>
          {totalVigentes} {totalVigentes === 1 ? 'contrato vigente' : 'contratos vigentes'}
          {totalUpcoming > 0 ? ` · ${totalUpcoming} ${totalUpcoming === 1 ? 'próximo' : 'próximos'}` : ''}
          {totalLapsed > 0 ? <span className="text-crit"> · {totalLapsed} sin renovar</span> : null}
          {owner ? ` · ${owners.find((o) => o.id === owner)?.name}` : ''}
        </>
      }
      tabs={tabs}
      activeTab={band ?? view}
      orphans={band === 'orphan' ? orphanRows : null}
      rows={shown}
      owners={owners}
      owner={owner}
      baseHref={href({ vence: band ?? undefined, ver: view === 'historial' ? 'historial' : undefined })}
      empty={
        band === 'orphan'
          ? 'Todos tus inmuebles rentados tienen contrato.'
          : band
            ? `Ningún contrato en “${BAND_LABEL[band]}”${owner ? ' para este propietario' : ''}.`
            : view === 'historial'
              ? 'Aún no hay contratos terminados.'
              : owner
                ? 'Este propietario no tiene contratos vigentes.'
                : 'Aún no tienes contratos. Crea uno desde un inmueble disponible.'
      }
    />
  )
}
