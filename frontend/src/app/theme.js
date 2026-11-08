import { useSyncExternalStore } from 'react'

const storageKey = 'leaveflow.theme'
const listeners = new Set()
let currentTheme

export function readStoredTheme() {
  try {
    const theme = typeof window === 'undefined' ? null : window.localStorage.getItem(storageKey)
    return theme === 'light' || theme === 'dark' ? theme : null
  } catch {
    return null
  }
}

export function resolveTheme() {
  const stored = readStoredTheme()
  if (stored) return stored
  try {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
  } catch {
    return 'light'
  }
}

export function applyTheme(theme) {
  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.dataset.theme = theme
    root.classList.toggle('dark', theme === 'dark')
    root.classList.toggle('light', theme === 'light')
  }
  currentTheme = theme
  for (const listener of listeners) listener()
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const getTheme = () => currentTheme ?? resolveTheme()
const getServerTheme = () => 'light'

function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark'
  applyTheme(next)
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(storageKey, next)
  } catch {
    // Theme switching still works when browser storage is unavailable.
  }
}

/** All mounted controls share the theme; only an explicit toggle persists it. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme, getServerTheme)
  return { theme, toggleTheme }
}
