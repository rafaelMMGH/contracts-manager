'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Drawer } from '@base-ui/react/drawer'
import { cn } from '@/lib/utils'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  /** Web shell: one line under the title. */
  description?: string
  /** Web shell: what saving does, or what is missing, beside the footer buttons. */
  footerNote?: string
  /** Desktop form-sheet max width (px). */
  width?: number
  children: React.ReactNode
  /** When omitted, the apple-sheet-footer bar is not rendered. */
  footer?: React.ReactNode
  /**
   * Keep sheet contents mounted while closed so uncontrolled form drafts survive
   * swipe/backdrop dismiss (cleared on full page reload).
   * @default false
   */
  keepMounted?: boolean
}

function useIsMobileSheet() {
  const [isMobile, setIsMobile] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const sync = () => {
      setIsMobile(mq.matches)
      setReady(true)
    }
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  return { isMobile, ready }
}

function SheetChrome({
  title,
  children,
  footer,
}: {
  title: string
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  const hasFooter = footer != null && footer !== false

  return (
    <>
      <div className="flex shrink-0 flex-col items-center">
        <div className="flex w-full justify-center pb-1 pt-3">
          <span className="h-1 w-10 rounded-full bg-black/15" aria-hidden />
        </div>
        <div className="flex w-full items-center justify-center border-b border-black/[0.06] px-4 pb-3.5 pt-1">
          <h2 className="max-w-[70%] truncate text-center text-[17px] font-semibold tracking-tight text-text-primary">
            {title}
          </h2>
        </div>
      </div>

      {/* Swipe-down dismiss works here too (scroll still wins when not at top). */}
      <div
        className={cn(
          'min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5',
          !hasFooter && 'pb-[max(1.25rem,env(safe-area-inset-bottom))]'
        )}
      >
        {children}
      </div>

      {hasFooter ? (
        <div
          className={cn(
            'apple-sheet-footer shrink-0 border-t border-black/[0.06] bg-[#F7F7F7]/95 max-md:bg-white/70 max-md:backdrop-blur-xl px-5 pt-3',
            'pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-xl'
          )}
        >
          {footer}
        </div>
      ) : null}
    </>
  )
}

export default function SlideSheet({
  open,
  onClose,
  title,
  description,
  footerNote,
  width = 500,
  children,
  footer,
  keepMounted = false,
}: Props) {
  const { isMobile, ready } = useIsMobileSheet()

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!ready) return null

  if (isMobile) {
    return (
      <Drawer.Root
        open={open}
        onOpenChange={(next) => {
          if (!next) onClose()
        }}
        swipeDirection="down"
      >
        <Drawer.Portal keepMounted={keepMounted}>
          <Drawer.Backdrop
            className={cn(
              'apple-drawer-backdrop fixed inset-0 z-50 bg-black/30',
              'supports-backdrop-filter:backdrop-blur-[2px]',
              // keepMounted leaves the portal in the DOM; disable hits when closed
              keepMounted && !open && 'pointer-events-none'
            )}
          />
          <Drawer.Viewport
            className={cn(
              'fixed inset-0 z-50 flex items-end justify-center',
              keepMounted && !open && 'pointer-events-none'
            )}
          >
            <Drawer.Popup
              className={cn(
                'apple-drawer-popup apple-sheet',
                'relative flex max-h-[min(92dvh,820px)] w-full flex-col overflow-hidden outline-none',
                'rounded-t-[28px] bg-[#F7F7F7] max-md:bg-[linear-gradient(170deg,#f8fbff_0%,#e9f1fd_100%)]',
                'shadow-[0_-12px_40px_rgba(15,23,42,0.14)]'
              )}
            >
              <Drawer.Content className="flex max-h-[min(92dvh,820px)] flex-col outline-none">
                <Drawer.Title className="sr-only">{title}</Drawer.Title>
                <Drawer.Description className="sr-only">
                  Desliza hacia abajo para cerrar.
                </Drawer.Description>
                <SheetChrome title={title} footer={footer}>
                  {children}
                </SheetChrome>
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    )
  }

  if (!keepMounted && !open) return null

  return (
    <DesktopPanel
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footerNote={footerNote}
      width={width}
      footer={footer}
    >
      {children}
    </DesktopPanel>
  )
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Web shell (md+) sheet: a centered modal with a titled header and a close
 * button. Focus moves in on open, stays inside while open (Tab wraps), and
 * returns to whatever opened it on close.
 */
function DesktopPanel({
  open,
  onClose,
  title,
  description,
  footerNote,
  width,
  footer,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  footerNote?: string
  width: number
  footer?: React.ReactNode
  children: React.ReactNode
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    if (!open) return
    const active = document.activeElement as HTMLElement | null
    // Opened from a menu: its item is gone by the time we close, so return to the menu's button.
    const menuButtonId = active?.closest('[role="menu"]')?.getAttribute('aria-labelledby')
    const opener = (menuButtonId && document.getElementById(menuButtonId)) || active
    const panel = panelRef.current
    // First form control if there is one, else the close button.
    const first =
      panel?.querySelector<HTMLElement>(
        'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])'
      ) ??
      panel?.querySelector<HTMLElement>(FOCUSABLE)
    first?.focus()

    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Tab' || !panel) return
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null
      )
      if (items.length === 0) return
      const firstEl = items[0]
      const lastEl = items[items.length - 1]
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault()
        lastEl.focus()
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault()
        firstEl.focus()
      }
    }
    panel?.addEventListener('keydown', onKey)
    return () => {
      panel?.removeEventListener('keydown', onKey)
      opener?.focus?.()
    }
  }, [open])

  const hasFooter = footer != null && footer !== false

  return (
    <>
      <div
        aria-hidden
        onClick={onClose}
        className={cn(
          'fixed inset-0 z-40 bg-black/20',
          'transition-opacity duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal={open}
        aria-hidden={!open}
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        style={{ ['--sheet-width' as string]: `${width}px` }}
        className={cn(
          'fixed z-50 flex w-[min(calc(100%-1rem),var(--sheet-width))] flex-col',
          'sheet-modal inset-0 m-auto h-fit max-h-[calc(100dvh-2rem)] rounded-2xl',
          'overflow-hidden border border-border bg-white',
          'shadow-[0_24px_48px_-12px_rgba(15,23,42,0.22)]',
          'transition-opacity duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
      >
        <div className="flex min-h-14 shrink-0 items-center gap-3 border-b border-border py-2.5 pl-5 pr-3">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="truncate text-[15px] font-semibold text-text-primary">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="text-[12.5px] text-text-muted">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-black/[0.05] hover:text-text-primary"
          >
            <X className="size-4" strokeWidth={2} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
        {hasFooter ? (
          <div
            className="flex shrink-0 items-center justify-end gap-2 border-t border-border bg-bg px-5 py-3"
          >
            {footerNote ? (
              <p role="status" className="mr-auto min-w-0 text-[12.5px] text-text-secondary">
                {footerNote}
              </p>
            ) : null}
            {footer}
          </div>
        ) : null}
      </div>
    </>
  )
}
