'use client'

import { useEffect } from 'react'
import { authClient } from '@/lib/authClient'

export function Providers({ children }: { children: React.ReactNode }) {
  // Renews the session cookie (at most once a day), so active users stay signed in.
  useEffect(() => {
    void authClient.getSession().catch(() => {})
  }, [])

  return children
}
