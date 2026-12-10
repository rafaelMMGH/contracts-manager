import { Children, cloneElement, Fragment, isValidElement, useId } from 'react'
import { UserRound } from 'lucide-react'
import { phoneDigits } from '@/lib/phone'
import { cn, initials } from '@/lib/utils'

/** Pieces shared by the Inmueble, Inquilino and Propietario forms. */

/** The label wraps its control, which gives it its name; the hint is linked with aria-describedby. */
export function FormField({
  label,
  required,
  hint,
  className,
  children,
}: {
  label: string
  required?: boolean
  hint?: string
  className?: string
  children: React.ReactNode
}) {
  const hintId = useId()
  const control = hint
    ? Children.map(children, (child) =>
        isValidElement<{ 'aria-describedby'?: string }>(child) && child.type !== Fragment
          ? cloneElement(child, { 'aria-describedby': hintId })
          : child
      )
    : children
  return (
    <div className={cn('space-y-1', className)}>
      <label className="block space-y-1">
        <span className="block text-[12px] font-medium text-text-secondary">
          {label}
          {required ? <span className="ml-0.5 text-brand-600" aria-hidden>*</span> : null}
        </span>
        {control}
      </label>
      {hint ? <p id={hintId} className="text-[12px] leading-snug text-text-muted">{hint}</p> : null}
    </div>
  )
}

/** One choice out of a few, as pills. Submits like a select. */
export function ChoicePills({
  label,
  name,
  options,
  defaultValue,
}: {
  label: string
  name: string
  options: { value: string; label: string }[]
  defaultValue: string
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-[12px] font-medium text-text-secondary">
        {label}
        <span className="ml-0.5 text-brand-600" aria-hidden>*</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.value} className="relative cursor-pointer">
            <input
              type="radio"
              name={name}
              value={o.value}
              required
              defaultChecked={defaultValue === o.value}
              className="peer sr-only"
            />
            <span
              className={cn(
                'flex h-9 items-center rounded-full border border-border bg-surface px-3.5 text-[13px] font-medium text-text-secondary transition-colors max-md:h-11 max-md:px-4',
                'hover:text-text-primary peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:text-white',
                'peer-focus-visible:[outline:2px_solid_rgb(var(--brand-600))] peer-focus-visible:[outline-offset:2px]'
              )}
            >
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** A titled group of optional fields. */
export function OptionalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section role="group" aria-label={title} className="space-y-3 border-t border-shade/[0.06] pt-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-text-primary">{title}</h3>
        <span className="text-[12px] text-text-muted">Opcional</span>
      </div>
      {children}
    </section>
  )
}

/** Dashed until there is a name, then the person's initials. */
export function InitialsTile({ name }: { name: string }) {
  const empty = name.trim() === ''
  return (
    <div
      aria-hidden
      className={cn(
        'flex size-16 shrink-0 items-center justify-center rounded-xl border text-[18px] font-semibold text-text-secondary',
        empty ? 'border-dashed border-shade/20 bg-surface' : 'border-transparent bg-shade/[0.04]'
      )}
    >
      {empty ? <UserRound className="size-5" strokeWidth={1.8} /> : initials(name)}
    </div>
  )
}

/** Label and value side by side; what doesn't exist yet reads "Aún no". */
export function Facts({ items }: { items: [label: string, value?: string][] }) {
  return (
    <dl className="grid auto-cols-fr grid-flow-col divide-x divide-shade/[0.08]">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0 px-3 first:pl-0 last:pr-0">
          <dt className="text-[12px] text-text-secondary">{label}</dt>
          <dd className="truncate text-[13px] font-medium tabular-nums text-text-primary">{value ?? 'Aún no'}</dd>
        </div>
      ))}
    </dl>
  )
}

/** On create: what this record will hold later, all still empty. */
export function NextSteps({
  title,
  description,
  items,
}: {
  title: string
  description: string
  items: string[]
}) {
  return (
    <section className="rounded-xl bg-shade/[0.035] p-4">
      <h3 className="text-[13px] font-semibold text-text-primary">{title}</h3>
      <p className="text-[12px] text-text-secondary">{description}</p>
      <div className="mt-3">
        <Facts items={items.map((label) => [label])} />
      </div>
    </section>
  )
}

export type KnownPhone = { name: string; phone: string }

/** Warns about a likely duplicate. Only a hint: two people can share a phone. */
export function samePhoneHint(known: KnownPhone[], phone: string): string | undefined {
  const digits = phoneDigits(phone)
  if (digits.length < 10) return undefined
  const match = known.find((k) => phoneDigits(k.phone) === digits)
  return match ? `Mismo teléfono que ${match.name}` : undefined
}
