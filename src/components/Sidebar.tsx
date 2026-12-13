'use client'

import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { signOut } from '@/lib/authClient'
import {
  Building2,
  ClipboardCheck,
  FileText,
  Home,
  KeyRound,
  LogOut,
  Plug,
  PanelLeft,
  Settings,
  Users,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import ThemeChoice from '@/components/ThemeChoice'
import type { SidebarLink, SidebarLinks } from '@/lib/sidebarLinks'
import { SIDEBAR_COOKIE } from '@/lib/sidebarState'

const navigation = [
  { name: 'Inicio', href: '/', icon: Home },
  { name: 'Inmuebles', href: '/houses', icon: Building2 },
  { name: 'Contratos', href: '/contracts', icon: FileText },
  { name: 'Inquilinos', href: '/tenants', icon: Users },
  { name: 'Propietarios', href: '/owners', icon: KeyRound },
]

const rowClass =
  'focus-inset flex h-8 items-center gap-2.5 rounded-lg px-3 text-[13.5px] text-text-primary transition-colors duration-150 hover:bg-shade/[0.04]'


const EXPANDED_W = 232
const COLLAPSED_W = 56
const EASE = 'duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none'

/** Text that fades out while the rail narrows; it stays in place so icons never shift. */
function Fade({ hidden, className, children }: { hidden: boolean; className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn('min-w-0 transition-opacity', EASE, hidden && 'opacity-0', className)}
      aria-hidden={hidden || undefined}
    >
      {children}
    </span>
  )
}

/**
 * Block that folds its height to zero and fades when the rail collapses.
 * The inner width is fixed so text doesn't rewrap while the sidebar animates.
 */
function Fold({ hidden, width, children }: { hidden: boolean; width: number; children: React.ReactNode }) {
  return (
    <div
      inert={hidden}
      className={cn(
        'grid transition-[grid-template-rows,opacity]',
        EASE,
        hidden ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <div style={{ width }}>{children}</div>
      </div>
    </div>
  )
}

function initials(name?: string | null) {
  return name
    ? name
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
    : '?'
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-1 mt-5 px-3 text-[12px] text-text-muted">{children}</p>
}

const MAX_SEGMENTS = 25

/** Sidebar meter: properties with photos and a map location, one segment per property. */
function CompletenessCard({ complete, total }: { complete: number; total: number }) {
  const segments = Math.min(Math.max(total, 1), MAX_SEGMENTS)
  const filled = total > 0 ? Math.round((complete / total) * segments) : 0
  const allDone = total > 0 && complete === total
  return (
    <div className="rounded-xl border border-border bg-surface p-3">
      <div className="flex items-center gap-2">
        <span className="flex size-5 items-center justify-center rounded-md border border-border">
          <ClipboardCheck className="size-3 text-text-secondary" strokeWidth={2} />
        </span>
        <span className="text-[13px] font-medium text-text-primary">Fichas completas</span>
        <span className="ml-auto rounded-md bg-shade/[0.05] px-1.5 py-0.5 text-[12px] font-medium text-text-primary tabular-nums">
          {total}
        </span>
      </div>
      {total === 0 ? (
        <p className="mt-3 text-[12px] text-text-muted">Aún no tienes inmuebles.</p>
      ) : (
        <>
          <p className="mt-3 text-[12px] text-text-muted">
            <span className="mr-1 text-[15px] font-semibold text-text-primary tabular-nums">
              {complete}
            </span>
            de {total} {total === 1 ? 'inmueble' : 'inmuebles'}
          </p>
          <div className="mt-2.5 flex gap-[2px]" aria-hidden>
            {Array.from({ length: segments }, (_, i) => (
              <span
                key={i}
                className={cn('h-2 flex-1 rounded-[1.5px]', i < filled ? 'bg-brand-500' : 'bg-shade/[0.08]')}
              />
            ))}
          </div>
        </>
      )}
      <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px]">
        <span className="min-w-0 truncate text-text-muted">
          {allDone ? 'Todas con fotos y mapa' : 'Con fotos y mapa'}
        </span>
        <Link href="/houses" className="shrink-0 font-medium text-brand-600 hover:text-brand-700">
          {total === 0 ? 'Agregar' : allDone ? 'Ver' : 'Completar'}
        </Link>
      </div>
    </div>
  )
}

function LinkList({
  label,
  links,
  icon: Icon,
  empty,
  isActive,
}: {
  label: string
  links: SidebarLink[]
  icon: typeof Building2
  empty: string
  isActive: (href: string) => boolean
}) {
  return (
    <>
      <SectionLabel>{label}</SectionLabel>
      {links.length === 0 ? (
        <p className="px-3 text-[12.5px] text-text-muted">{empty}</p>
      ) : (
        <div className="space-y-0.5">
          {links.map((link) => (
            <Link
              key={link.id}
              href={link.href}
              className={cn(
                rowClass,
                isActive(link.href) && 'bg-shade/[0.06] font-medium hover:bg-shade/[0.06]'
              )}
            >
              <Icon className="size-4 shrink-0 text-text-secondary" strokeWidth={1.7} />
              <span className="flex-1 truncate">{link.label}</span>
              {link.count !== undefined ? (
                <span className="text-[12px] text-text-muted tabular-nums">{link.count}</span>
              ) : null}
            </Link>
          ))}
        </div>
      )}
    </>
  )
}

const NARROW_QUERY = '(max-width: 1023px)'

function subscribeNarrow(onChange: () => void) {
  const mq = window.matchMedia(NARROW_QUERY)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

/** Below lg (tablets, small laptops) the sidebar starts as icons so the page keeps its width. */
function useNarrow() {
  return useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(NARROW_QUERY).matches,
    () => false
  )
}

export default function Sidebar({
  user,
  links,
  initialCollapsed = false,
}: {
  user: { name?: string | null; email?: string | null }
  links: SidebarLinks
  initialCollapsed?: boolean
}) {
  const pathname = usePathname()
  const [savedCollapsed, setSavedCollapsed] = useState(initialCollapsed)
  // On narrow screens opening it is temporary and not saved.
  const [openOnNarrow, setOpenOnNarrow] = useState(false)
  const narrow = useNarrow()
  const collapsed = narrow ? !openOnNarrow : savedCollapsed

  const toggle = () => {
    if (narrow) {
      setOpenOnNarrow((v) => !v)
      return
    }
    const next = !savedCollapsed
    setSavedCollapsed(next)
    document.cookie = `${SIDEBAR_COOKIE}=${next ? 1 : 0}; path=/; max-age=31536000; samesite=lax`
  }

  return (
    <aside
      style={{ width: collapsed ? COLLAPSED_W : EXPANDED_W }}
      className={cn('relative flex shrink-0 flex-col overflow-hidden whitespace-nowrap bg-bg transition-[width]', EASE)}
    >
      <div className="flex items-center gap-2 px-4 pb-6 pt-[18px]">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-text-primary text-surface">
          <Building2 className="size-3.5" strokeWidth={2.2} />
        </span>
        <Fade hidden={collapsed} className="flex flex-1 items-center gap-2 pr-9">
          <span className="text-[14px] font-semibold text-text-primary">Contratos</span>
        </Fade>
      </div>

      {/* Sits at the right edge when open; slides over the logo when collapsed and shows on hover. */}
      <button
        onClick={toggle}
        aria-label={collapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'}
        aria-expanded={!collapsed}
        title={collapsed ? 'Expandir' : 'Contraer'}
        style={{ left: collapsed ? 14 : EXPANDED_W - 12 - 28 }}
        className={cn(
          'absolute top-4 flex size-7 items-center justify-center rounded-md text-text-muted transition-[left,opacity,background-color]',
          EASE,
          collapsed
            ? 'bg-bg opacity-0 hover:bg-[rgb(var(--line))] hover:opacity-100 focus-visible:opacity-100'
            : 'hover:bg-shade/[0.05]'
        )}
      >
        <PanelLeft className="size-4" strokeWidth={1.8} />
      </button>

      <div className="flex-1 overflow-y-auto overflow-x-hidden px-2">
        <nav aria-label="Navegación principal" className="space-y-0.5">
          {navigation.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(item.href + '/')
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.name : undefined}
                aria-label={collapsed ? item.name : undefined}
                aria-current={active ? 'page' : undefined}
                className={cn(rowClass, active && 'bg-shade/[0.06] font-medium hover:bg-shade/[0.06]')}
              >
                <item.icon className="size-4 shrink-0 text-text-secondary" strokeWidth={1.7} />
                <Fade hidden={collapsed} className="truncate">
                  {item.name}
                </Fade>
              </Link>
            )
          })}
        </nav>

        <Fold hidden={collapsed} width={EXPANDED_W - 16}>
          <LinkList
            label="Inmuebles recientes"
            links={links.recentHouses}
            icon={Building2}
            empty="Aún no tienes inmuebles."
            isActive={(href) => pathname === href}
          />
          <LinkList
            label="Propietarios"
            links={links.topOwners}
            icon={KeyRound}
            empty="Aún no tienes propietarios."
            isActive={(href) => pathname === href}
          />
        </Fold>
      </div>

      <div className="px-3 pb-3 pt-3">
        <Fold hidden={collapsed} width={EXPANDED_W - 24}>
          <div className="pb-3">
            <CompletenessCard {...links.completeness} />
          </div>
        </Fold>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Cuenta"
            className="flex w-full items-center gap-2.5 rounded-lg text-left"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-text-primary text-[12px] font-semibold text-surface">
              {initials(user.name)}
            </span>
            <Fade hidden={collapsed} className="flex flex-1 items-center gap-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-text-primary">
                  {user.name ?? 'Usuario'}
                </span>
                <span className="block truncate text-[12px] text-text-muted">{user.email}</span>
              </span>
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md text-text-muted">
                <Settings className="size-4" strokeWidth={1.8} />
              </span>
            </Fade>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top">
            <ThemeChoice />
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link href="/connections" />}>
              <Plug className="size-3.5" />
              Conexiones
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => signOut()}>
              <LogOut className="size-3.5" />
              Cerrar sesión
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  )
}
