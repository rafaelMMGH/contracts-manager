import { getSession } from '@/lib/session'

/** The signed-in user's id. Sessions are deleted with their user, so it always exists. */
export async function requireUserId(): Promise<string> {
  const session = await getSession()
  if (!session) throw new Error('No autenticado')
  return session.user.id
}
