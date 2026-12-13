import { verifyOAuthQueryParams } from '@better-auth/oauth-provider'
import { redirect } from 'next/navigation'
import { Building2, Check, X } from 'lucide-react'
import { auth } from '@/lib/auth'
import { describeApp } from '@/lib/mcp/connections'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/session'
import ConsentButtons from './ConsentButtons'

export const metadata = { title: 'Conectar aplicación' }

const CAN = [
  'Tus inmuebles, con su dirección y estado',
  'Tus contratos: fechas, renta, depósito y pendientes',
  'Nombres de inquilinos y propietarios, y el teléfono o correo de la persona que busques',
]
const CANNOT = [
  'Crear, firmar, terminar ni eliminar nada',
  'Ver CURP, RFC, ingresos ni referencias',
]

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main id="main-content" className="flex min-h-[100dvh] items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-[460px]">
        <p className="mb-5 flex items-center gap-2 text-[14px] font-semibold text-text-primary">
          <span className="flex size-7 items-center justify-center rounded-md bg-text-primary text-surface">
            <Building2 className="size-4" strokeWidth={2.2} aria-hidden />
          </span>
          Contratos
        </p>
        <div className="overflow-hidden rounded-[20px] border border-border bg-surface">{children}</div>
      </div>
    </main>
  )
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Shell>
      <div className="px-6 py-6">
        <h1 className="text-[20px] font-semibold tracking-tight text-text-primary">{title}</h1>
        <p className="mt-2 text-[14px] text-text-secondary">{children}</p>
      </div>
    </Shell>
  )
}

function List({ title, items, allowed }: { title: string; items: string[]; allowed: boolean }) {
  const Icon = allowed ? Check : X
  return (
    <div>
      <h2 className="text-[13px] font-medium text-text-secondary">{title}</h2>
      <ul className="mt-2 space-y-2">
        {items.map((item) => (
          <li key={item} className="flex gap-2.5 text-[14px] text-text-primary">
            <Icon className="mt-0.5 size-4 shrink-0 text-text-secondary" strokeWidth={2} aria-hidden />
            {item}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default async function ConsentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(await searchParams))
    for (const item of [value ?? []].flat()) query.append(key, item)

  // Signed by us when the app asked for access, so nobody can make up this page's link.
  const { secret } = await auth.$context
  const client = (await verifyOAuthQueryParams(query.toString(), secret))
    ? await prisma.oauthClient.findUnique({
        where: { clientId: query.get('client_id') ?? '' },
        select: { clientId: true, name: true },
      })
    : null
  if (!client)
    return (
      <Message title="Este enlace ya no sirve">
        Vuelve a la aplicación que querías conectar y empieza de nuevo.
      </Message>
    )

  const session = await getSession()
  if (!session) redirect(`/login?${query}`)

  const { name, company } = describeApp(client)
  const access = await prisma.mcpAccess.findUnique({
    where: { userId: session.user.id },
    select: { enabled: true },
  })
  if (!access?.enabled)
    return (
      <Message title={`Aún no puedes conectar ${name}`}>
        La cuenta {session.user.email} no tiene acceso al conector. Pídelo al administrador.
      </Message>
    )

  return (
    <Shell>
      <div className="space-y-5 px-6 py-6">
        <div>
          <h1 className="text-balance text-[20px] font-semibold tracking-tight text-text-primary">
            {name} quiere consultar tu cartera
          </h1>
          <p className="mt-1 break-words text-[13.5px] text-text-secondary">Cuenta: {session.user.email}</p>
        </div>
        <List title="Podrá ver" items={CAN} allowed />
        <List title="No podrá" items={CANNOT} allowed={false} />
        <p className="border-t border-border pt-4 text-[13px] leading-relaxed text-text-secondary">
          Lo que consulte se envía a {company}, que lo trata según sus propias condiciones. Permítelo
          solo si tú empezaste esta conexión. Puedes quitarla cuando quieras en Conexiones.
        </p>
      </div>
      <ConsentButtons />
    </Shell>
  )
}
