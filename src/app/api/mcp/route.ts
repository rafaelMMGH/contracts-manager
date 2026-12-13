import { requireMcpAuth } from '@better-auth/mcp'
import { createMcpHandler } from 'mcp-handler'
import { auth, MCP_SCOPE, MCP_URL } from '@/lib/auth'
import { isConnected } from '@/lib/mcp/connections'
import { runAsUser } from '@/lib/mcp/currentUser'
import { registerTools } from '@/lib/mcp/tools'

const serve = createMcpHandler(registerTools, {
  serverInfo: { name: 'contracts-manager', version: '1.0' },
  instructions: ['Conector de Contratos para gestores de inmuebles en renta en México.',
    'Solo consulta: para crear, firmar o terminar contratos, pide al gestor que use la web.',
    'Montos en MXN. Fechas según el día de la Ciudad de México.',
    'Las listas muestran hasta 25 resultados; usa offset para ver más.',
    'No inventes datos: si una herramienta no devuelve algo, dilo.'
  ].join('\n'),
})

/** Tells the app to ask the gestor for permission again. */
function disconnected() {
  const metadata = new URL('/.well-known/oauth-protected-resource/api/mcp', MCP_URL)
  return Response.json(
    { jsonrpc: '2.0', error: { code: -32000, message: 'Disconnected by the user' }, id: null },
    {
      status: 401,
      headers: {
        'WWW-Authenticate': `Bearer error="invalid_token", scope="${MCP_SCOPE}", resource_metadata="${metadata}"`,
      },
    }
  )
}

/** The token's signature, expiry, audience and scope are checked before this runs. */
const handler = requireMcpAuth(
  auth,
  async (request, { sub, azp, iat }) => {
    if (typeof sub !== 'string' || typeof azp !== 'string' || typeof iat !== 'number') return disconnected()
    if (!(await isConnected(sub, azp, iat))) return disconnected()
    return runAsUser(sub, () => serve(request))
  },
  { resource: MCP_URL, requiredScopes: [MCP_SCOPE] }
)

export { handler as GET, handler as POST }
