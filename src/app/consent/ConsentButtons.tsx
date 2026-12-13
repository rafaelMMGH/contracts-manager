'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { authClient } from '@/lib/authClient'

export default function ConsentButtons() {
  const [pending, setPending] = useState<'allow' | 'cancel' | null>(null)
  const [error, setError] = useState(false)

  async function answer(accept: boolean) {
    setPending(accept ? 'allow' : 'cancel')
    setError(false)
    // On success the client goes back to the app by itself, so the buttons stay off.
    const { error } = await authClient.oauth2.consent({ accept }).catch(() => ({ error: true }))
    if (!error) return
    setError(true)
    setPending(null)
  }

  return (
    <div className="border-t border-border bg-bg px-6 py-3">
      {error ? (
        <p role="alert" className="mb-3 rounded-[10px] bg-crit/10 px-3 py-2.5 text-[13px] text-crit">
          No se pudo completar. Vuelve a la aplicación y empieza de nuevo.
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => answer(false)}
          disabled={pending !== null}
          className="btn-ghost disabled:cursor-not-allowed disabled:opacity-50 max-md:min-h-11"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => answer(true)}
          disabled={pending !== null}
          className="btn-primary disabled:cursor-not-allowed disabled:opacity-50 max-md:min-h-11"
        >
          {pending === 'allow' ? <Loader2 className="size-4 animate-spin" strokeWidth={2} aria-hidden /> : null}
          Permitir
        </button>
      </div>
    </div>
  )
}
