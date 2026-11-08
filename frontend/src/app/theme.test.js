import { afterEach, describe, expect, it, vi } from 'vitest'

import { applyTheme, readStoredTheme, resolveTheme } from './theme'

afterEach(() => vi.unstubAllGlobals())

describe('theme preference', () => {
  it('falls back to light without browser globals', () => {
    vi.stubGlobal('window', undefined)
    expect(readStoredTheme()).toBeNull()
    expect(resolveTheme()).toBe('light')
    expect(() => applyTheme('light')).not.toThrow()
  })

  it.each(['light', 'dark'])('prefers a stored %s theme over the system', theme => {
    const getItem = vi.fn(() => theme)
    const setItem = vi.fn()
    const matchMedia = vi.fn(() => ({ matches: theme !== 'dark' }))
    vi.stubGlobal('window', { localStorage: { getItem, setItem }, matchMedia })
    expect(readStoredTheme()).toBe(theme)
    expect(resolveTheme()).toBe(theme)
    expect(getItem).toHaveBeenCalledWith('leaveflow.theme')
    expect(matchMedia).not.toHaveBeenCalled()
    expect(setItem).not.toHaveBeenCalled()
  })

  it.each([null, 'invalid', 'DARK'])('ignores %s and reads the system preference without storing it', stored => {
    const setItem = vi.fn()
    const matchMedia = vi.fn(() => ({ matches: true }))
    vi.stubGlobal('window', { localStorage: { getItem: () => stored, setItem }, matchMedia })
    expect(readStoredTheme()).toBeNull()
    expect(resolveTheme()).toBe('dark')
    expect(matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)')
    expect(setItem).not.toHaveBeenCalled()
  })

  it('uses light when the system is light or matchMedia is unavailable', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) })
    expect(resolveTheme()).toBe('light')
    vi.stubGlobal('window', {})
    expect(resolveTheme()).toBe('light')
  })

  it('tolerates private-mode storage and media-query failures', () => {
    vi.stubGlobal('window', {
      get localStorage() { throw new Error('Storage blocked') },
      matchMedia: () => ({ matches: true }),
    })
    expect(readStoredTheme()).toBeNull()
    expect(resolveTheme()).toBe('dark')
    vi.stubGlobal('window', { matchMedia: () => { throw new Error('Media queries blocked') } })
    expect(resolveTheme()).toBe('light')
  })

  it('applies both HeroUI selectors while preserving unrelated classes and storage', () => {
    const classes = new Set(['app', 'light'])
    const root = {
      dataset: {},
      classList: { toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name) },
    }
    const setItem = vi.fn()
    vi.stubGlobal('document', { documentElement: root })
    vi.stubGlobal('window', { localStorage: { setItem } })
    applyTheme('dark')
    expect(root.dataset.theme).toBe('dark')
    expect([...classes]).toEqual(['app', 'dark'])
    applyTheme('light')
    expect(root.dataset.theme).toBe('light')
    expect([...classes]).toEqual(['app', 'light'])
    expect(setItem).not.toHaveBeenCalled()
  })
})
