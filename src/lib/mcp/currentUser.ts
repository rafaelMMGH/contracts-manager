import { AsyncLocalStorage } from 'node:async_hooks'

const caller = new AsyncLocalStorage<string>()

/** Runs a request for the gestor its token belongs to. Only /api/mcp calls this, after checking the token. */
export function runAsUser<T>(userId: string, work: () => T): T {
  return caller.run(userId, work)
}

export async function getCurrentUserId(): Promise<string> {
  const userId = caller.getStore()
  if (!userId) throw new Error('MCP: llamada sin usuario')
  return userId
}
