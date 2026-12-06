'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import {
  CommandHints,
  CommandResults,
  CommandScopes,
  Kbd,
  useCommandList,
  type CommandRow,
} from './commands'
import { HOME_SEARCH_INPUT_ID, HOME_SEARCH_OPEN } from './HomeSearch'

export const OPEN_COMMAND_PALETTE = 'open-command-palette'

/** Open search from anywhere (e.g. the header "Buscar" button). */
export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE))
}

/**
 * ⌘K / Ctrl+K search. On the home page the home search bar is the one search
 * surface, so the shortcut focuses it; elsewhere this dialog opens with the
 * same commands and results.
 */
export default function CommandPalette() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const list = useCommandList(open)
  const inputRef = useRef<HTMLInputElement>(null)
  const { reset } = list

  const openRef = useRef(open)
  useEffect(() => {
    openRef.current = open
  }, [open])

  const show = useCallback(
    (next: boolean) => {
      if (next && !openRef.current) {
        const home = document.getElementById(HOME_SEARCH_INPUT_ID)
        if (home) {
          home.focus()
          home.dispatchEvent(new Event(HOME_SEARCH_OPEN))
          return
        }
        reset()
      }
      setOpen(next)
    },
    [reset]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        show(!openRef.current)
      }
    }
    const onOpen = () => show(true)
    window.addEventListener('keydown', onKey)
    window.addEventListener(OPEN_COMMAND_PALETTE, onOpen)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener(OPEN_COMMAND_PALETTE, onOpen)
    }
  }, [show])

  const choose = (row: CommandRow | undefined) => {
    const href = list.choose(row)
    if (!href) return
    setOpen(false)
    router.push(href)
  }

  const onInputKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      list.move(1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      list.move(-1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(list.flat[list.active])
    } else if (e.key === 'Escape' && list.picking) {
      // First Esc leaves "Nuevo contrato"; the next one closes the dialog.
      e.preventDefault()
      e.stopPropagation()
      list.cancelPicking()
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => show(v)}>
      <DialogContent
        showCloseButton={false}
        className="top-[18%] max-w-[560px] translate-y-0 gap-0 overflow-hidden rounded-xl bg-white p-0 sm:max-w-[560px]"
      >
        <DialogTitle className="sr-only">Buscar</DialogTitle>
        <div className="flex items-center gap-2.5 border-b border-border px-4">
          <Search className="size-4 shrink-0 text-text-muted" strokeWidth={2} aria-hidden />
          <input
            ref={inputRef}
            autoFocus
            value={list.query}
            onChange={(e) => list.setQuery(e.target.value)}
            onKeyDown={onInputKey}
            role="combobox"
            aria-label={list.picking ? 'Elige el inmueble del nuevo contrato' : 'Buscar o ejecutar un comando'}
            aria-expanded
            aria-controls="command-palette-list"
            aria-autocomplete="list"
            aria-activedescendant={
              list.flat[list.active] ? `command-palette-${list.active}` : undefined
            }
            placeholder={
              list.picking
                ? '¿En qué inmueble es el nuevo contrato?'
                : 'Busca un contrato, inmueble, inquilino o propietario…'
            }
            className="h-12 flex-1 border-0 bg-transparent p-0 text-[14px] text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-0"
          />
          <Kbd>esc</Kbd>
        </div>
        <CommandScopes list={list} onRefocus={() => inputRef.current?.focus()} />
        <CommandResults
          list={list}
          idPrefix="command-palette"
          onChoose={choose}
          className="max-h-[360px]"
        />
        <CommandHints />
      </DialogContent>
    </Dialog>
  )
}
