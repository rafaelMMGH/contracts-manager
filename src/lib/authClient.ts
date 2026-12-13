import { oauthProviderClient } from '@better-auth/oauth-provider/client'
import { createAuthClient } from 'better-auth/react'

export const authClient = createAuthClient({ plugins: [oauthProviderClient()] })

export async function signOut() {
  await authClient.signOut()
  // A full load, so no page of the previous user stays in memory.
  window.location.href = '/login'
}
