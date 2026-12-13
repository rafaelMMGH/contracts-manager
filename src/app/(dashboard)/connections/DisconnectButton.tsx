'use client'

import { useTransition } from 'react'
import { toast } from 'sonner'
import { disconnectApp } from './actions'

export default function DisconnectButton({ clientId, name }: { clientId: string; name: string }) {
  const [pending, startTransition] = useTransition()

  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`Desconectar ${name}`}
      onClick={() =>
        startTransition(async () => {
          try {
            await disconnectApp(clientId)
            toast.success(`${name} ya no puede consultar tu cartera`)
          } catch {
            toast.error(`No se pudo desconectar ${name}. Inténtalo de nuevo.`)
          }
        })
      }
      className="btn-ghost shrink-0 disabled:cursor-not-allowed disabled:opacity-50 max-md:min-h-11"
    >
      {pending ? 'Desconectando…' : 'Desconectar'}
    </button>
  )
}
