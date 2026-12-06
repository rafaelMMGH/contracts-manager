'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { ChevronDown } from 'lucide-react'

/** Owner select for the Contratos table; keeps the other filters in the URL. */
export default function OwnerFilter({
  owners,
  value,
}: {
  owners: { id: string; name: string }[]
  value: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()

  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Propietario</span>
      <select
        value={value}
        onChange={(e) => {
          const next = new URLSearchParams(params.toString())
          if (e.target.value) next.set('propietario', e.target.value)
          else next.delete('propietario')
          const qs = next.toString()
          router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
        }}
        className="h-8 appearance-none rounded-lg border border-border bg-white pl-3 pr-8 text-[13px] text-text-primary transition-colors hover:border-black/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <option value="">Todos los propietarios</option>
        {owners.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 size-3.5 text-text-muted"
        strokeWidth={2}
        aria-hidden
      />
    </label>
  )
}
