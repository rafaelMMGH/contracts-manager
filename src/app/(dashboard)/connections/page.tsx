import Link from 'next/link'
import { ArrowLeft, Plug } from 'lucide-react'
import { MCP_URL } from '@/lib/auth'
import { getConnections } from '@/lib/mcp/connections'
import { prisma } from '@/lib/prisma'
import { requireUserId } from '@/lib/requireUserId'
import DisconnectButton from './DisconnectButton'

const card = 'rounded-[20px] border border-border bg-surface'
const dateFormat = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Mexico_City',
})

export default async function ConnectionsPage() {
  const userId = await requireUserId()
  const [connections, access] = await Promise.all([
    getConnections(userId),
    prisma.mcpAccess.findUnique({ where: { userId }, select: { enabled: true } }),
  ])

  return (
    <div className="mx-auto w-full max-w-[720px] space-y-2.5 max-md:-mx-4 max-md:w-auto">
      <section className={`${card} px-6 py-5`}>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-md text-[13px] font-medium text-text-secondary transition-colors hover:text-text-primary max-md:min-h-11"
        >
          <ArrowLeft className="size-3.5" strokeWidth={2} aria-hidden />
          Inicio
        </Link>
        <h2 className="mt-2 text-[20px] font-semibold tracking-tight text-text-primary">Claude y ChatGPT</h2>
        <p className="mt-1 text-[14px] text-text-secondary">
          Pregúntales por tus inmuebles y contratos. Solo pueden consultar, nunca cambiar nada.
        </p>
      </section>

      <section className={card} aria-labelledby="connected">
        <h3 id="connected" className="px-6 pb-3 pt-5 text-[15px] font-semibold text-text-primary">
          Aplicaciones conectadas
        </h3>
        {connections.length === 0 ? (
          <p className="px-6 pb-5 text-[14px] text-text-secondary">Aún no conectas ninguna.</p>
        ) : (
          <ul className="divide-y divide-border border-t border-border">
            {connections.map(({ clientId, name, since }) => (
              <li key={clientId} className="flex items-center gap-3 px-6 py-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-shade/[0.045] text-text-secondary">
                  <Plug className="size-[18px]" strokeWidth={1.75} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium text-text-primary">{name}</span>
                  <span className="block text-[12.5px] text-text-muted">Desde el {dateFormat.format(since)}</span>
                </span>
                <DisconnectButton clientId={clientId} name={name} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${card} px-6 py-5`}>
        <h3 className="text-[15px] font-semibold text-text-primary">Conectar una aplicación</h3>
        {access?.enabled ? (
          <>
            <p className="mt-1 text-[14px] text-text-secondary">
              En Claude o ChatGPT, agrega un conector personalizado con esta dirección:
            </p>
            <code className="mt-3 block select-all break-all rounded-[10px] bg-shade/[0.04] px-3 py-2.5 text-[13px] text-text-primary">
              {MCP_URL}
            </code>
          </>
        ) : (
          <p className="mt-1 text-[14px] text-text-secondary">
            Tu cuenta aún no tiene acceso al conector. Pídelo al administrador.
          </p>
        )}
      </section>
    </div>
  )
}
