'use client'

import { useState } from 'react'
import Image from 'next/image'
import { authClient } from '@/lib/authClient'
import { useRouter } from 'next/navigation'
import { Loader2, Building2 } from 'lucide-react'
import { FormField } from '@/components/SheetForm'
import { cn } from '@/lib/utils'

// 16px on phones, so iOS doesn't zoom in on focus.
const field = 'field-input max-md:h-11 max-md:text-base'

function BrandMark({ inverted = false, className }: { inverted?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2 text-[14px] font-semibold', className)}>
      <span
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-md',
          inverted ? 'bg-surface text-text-primary' : 'bg-text-primary text-surface'
        )}
      >
        <Building2 className="size-4" strokeWidth={2.2} aria-hidden />
      </span>
      <span className={inverted ? 'text-white' : 'text-text-primary'}>Contratos</span>
    </div>
  )
}

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { data, error } = await authClient.signIn
      .email({ email, password })
      .catch(() => ({ data: null, error: { status: 0 } }))

    setLoading(false)

    if (error) {
      setError(
        error.status === 429
          ? 'Demasiados intentos. Espera 15 minutos y vuelve a intentarlo.'
          : error.status === 400 || error.status === 401
            ? 'Correo o contraseña incorrectos'
            : 'No pudimos iniciar sesión. Inténtalo de nuevo.'
      )
    } else if (!data?.redirect) {
      // Coming from Claude or ChatGPT, the client goes on to the consent page by itself.
      router.push('/')
      router.refresh()
    }
  }

  return (
    <div className="grid min-h-[100dvh] gap-2.5 bg-bg p-2.5 lg:grid-cols-[1.2fr_1fr]">
      <aside className="relative hidden overflow-hidden rounded-[20px] lg:block">
        <Image
          src="/login-hero.jpg"
          alt="Contrato de arrendamiento sobre una mesa en un departamento iluminado"
          fill
          priority
          sizes="55vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-black/50" />

        <div className="relative flex h-full flex-col justify-between p-10">
          <BrandMark inverted />
          <div className="max-w-md space-y-3">
            <h2 className="text-balance text-4xl font-semibold tracking-[-0.02em] text-white">
              Claridad en cada arrendamiento
            </h2>
            <p className="max-w-[40ch] text-[15px] leading-relaxed text-white/85">
              Contratos, inmuebles e inquilinos en un solo lugar, listos cuando los necesitas.
            </p>
          </div>
        </div>
      </aside>

      <main id="main-content" className="flex items-center justify-center px-2 py-10">
        <div className="login-reveal w-full max-w-[420px]">
          <BrandMark className="mb-5 lg:hidden" />

          <form
            onSubmit={handleSubmit}
            className="overflow-hidden rounded-[20px] border border-border bg-surface"
          >
            <div className="space-y-4 px-6 py-6">
              <div>
                <h1 className="text-[20px] font-semibold tracking-tight text-text-primary">
                  Bienvenido de vuelta
                </h1>
                <p className="mt-1 text-[13.5px] text-text-secondary">Entra con tu correo y contraseña</p>
              </div>

              {error ? (
                <p role="alert" className="rounded-[10px] bg-crit/10 px-3 py-2.5 text-[13px] text-crit">
                  {error}
                </p>
              ) : null}

              <FormField label="Correo electrónico" required>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="tu@correo.com"
                  aria-invalid={error ? true : undefined}
                  className={field}
                />
              </FormField>
              <FormField label="Contraseña" required>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="Tu contraseña"
                  aria-invalid={error ? true : undefined}
                  className={field}
                />
              </FormField>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-border bg-bg px-6 py-3">
              <p className="text-[12.5px] text-text-secondary">Solo usuarios autorizados</p>
              <button
                type="submit"
                disabled={loading}
                className="btn-primary shrink-0 disabled:cursor-not-allowed disabled:opacity-50 max-md:min-h-11"
              >
                {loading ? <Loader2 className="size-4 animate-spin" strokeWidth={2} aria-hidden /> : null}
                {loading ? 'Entrando…' : 'Iniciar sesión'}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}
