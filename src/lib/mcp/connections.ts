import { prisma } from '@/lib/prisma'

type App = { clientId: string; name: string | null }

/** How an app is shown, and who receives what it reads. */
export function describeApp({ clientId, name }: App) {
  const company = new URL(clientId).hostname === 'chatgpt.com' ? 'OpenAI' : 'Anthropic'
  return { name: name ?? company, company }
}

/**
 * Whether the gestor still allows the app. Tokens last an hour, so this is what
 * makes a disconnection immediate, also for tokens from before a reconnection.
 */
export async function isConnected(userId: string, clientId: string, tokenIssuedAt: number): Promise<boolean> {
  const consent = await prisma.oauthConsent.findFirst({
    where: { userId, clientId },
    orderBy: { createdAt: 'asc' },
    select: { createdAt: true },
  })
  return consent != null && tokenIssuedAt * 1000 >= consent.createdAt.getTime()
}

export async function getConnections(userId: string) {
  const consents = await prisma.oauthConsent.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: { clientId: true, createdAt: true, client: { select: { name: true } } },
  })
  return consents.map(({ clientId, createdAt, client }) => ({
    clientId,
    name: describeApp({ clientId, name: client.name }).name,
    since: createdAt,
  }))
}

export async function disconnect(userId: string, clientId: string): Promise<void> {
  const where = { userId, clientId }
  await prisma.$transaction([
    prisma.oauthConsent.deleteMany({ where }),
    prisma.oauthAccessToken.deleteMany({ where }),
    prisma.oauthRefreshToken.deleteMany({ where }),
  ])
}
