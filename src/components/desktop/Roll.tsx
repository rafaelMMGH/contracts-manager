import { cn } from '@/lib/utils'

/**
 * A figure whose characters roll up into place on the web home entrance.
 * The final text is always in the DOM (screen readers and failed scripts see it);
 * only the per-character reveal is animated, in CSS (`.roll-char`).
 */
export default function Roll({
  text,
  delay = 0,
  className,
}: {
  text: string
  /** ms before the first character starts. */
  delay?: number
  className?: string
}) {
  return (
    <span className={cn('roll', className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="roll-track">
        {Array.from(text).map((ch, i) => (
          <span
            key={i}
            className="roll-char"
            style={{ ['--d' as string]: `${delay}ms`, ['--i' as string]: i }}
          >
            {ch === ' ' ? ' ' : ch}
          </span>
        ))}
      </span>
    </span>
  )
}
