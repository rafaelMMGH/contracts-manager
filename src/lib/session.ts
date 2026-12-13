import { cache } from 'react'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'

/**
 * The signed-in user, or null. Pages can't write cookies, so this never renews
 * the session: Providers does, from the browser.
 */
export const getSession = cache(async () =>
  auth.api.getSession({ headers: await headers(), query: { disableRefresh: true } })
)
