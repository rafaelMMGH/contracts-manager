'use client'

import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { THEME_KEY } from './themeScript'

/** What the person picked. "system" follows the computer's light or dark setting. */
export type ThemePreference = 'light' | 'dark' | 'system'

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())
const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

function stored(): ThemePreference {
  try {
    const t = localStorage.getItem(THEME_KEY)
    return t === 'light' || t === 'dark' ? t : 'system'
  } catch {
    return 'system'
  }
}

/** Puts `.dark` on <html> to match a preference. */
function paint(pref: ThemePreference) {
  const dark = pref === 'dark' || (pref === 'system' && darkQuery().matches)
  document.documentElement.classList.toggle('dark', dark)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Another tab changed it.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_KEY) return
    paint(stored())
    listener()
  }
  // The computer switched light/dark while "Sistema" is on.
  const query = darkQuery()
  const onSystem = () => {
    if (stored() === 'system') paint('system')
  }
  window.addEventListener('storage', onStorage)
  query.addEventListener('change', onSystem)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
    query.removeEventListener('change', onSystem)
  }
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, stored, () => 'system')
}

/**
 * Saves and applies a preference. The page crossfades into the new colors
 * (View Transitions); browsers without it, and reduced motion, just swap.
 */
export function setThemePreference(pref: ThemePreference) {
  const root = document.documentElement
  const wasDark = root.classList.contains('dark')
  const apply = () => {
    try {
      localStorage.setItem(THEME_KEY, pref)
    } catch {}
    paint(pref)
    flushSync(notify)
  }

  const willBeDark = pref === 'dark' || (pref === 'system' && darkQuery().matches)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (wasDark === willBeDark || reduced || typeof document.startViewTransition !== 'function') {
    apply()
    return
  }
  root.classList.add('theme-fade')
  document.startViewTransition(apply).finished.finally(() => root.classList.remove('theme-fade'))
}
