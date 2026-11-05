import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import UserAvatar, { getInitials, tintIndex } from './UserAvatar'

describe('UserAvatar', () => {
  it('builds initials from the first and last word of the name', () => {
    expect(getInitials('Mei Chan')).toBe('MC')
    expect(getInitials('  alex  tsz kin wong ')).toBe('AW')
    expect(getInitials('Kevin')).toBe('KE')
    expect(getInitials('')).toBe('?')
    expect(getInitials(null)).toBe('?')
  })

  it('picks the tint as id modulo 6', () => {
    expect(tintIndex(0)).toBe(0)
    expect(tintIndex(7)).toBe(1)
    expect(tintIndex(11)).toBe(5)
    expect(tintIndex(12)).toBe(0)
  })

  it('falls back to a stable name-based tint when there is no numeric id', () => {
    const tint = tintIndex(undefined, 'Mei Chan')
    expect(tint).toBeGreaterThanOrEqual(0)
    expect(tint).toBeLessThan(6)
    expect(tintIndex(undefined, 'Mei Chan')).toBe(tint)
  })

  it('renders initials, the tint and a supported size', () => {
    const html = renderToStaticMarkup(<UserAvatar id={8} name="Mei Chan" size={24} />)
    expect(html).toContain('>MC<')
    expect(html).toContain('data-tint="2"')
    expect(html).toContain('data-size="24"')
    expect(renderToStaticMarkup(<UserAvatar id={1} name="A B" size={99} />)).toContain(
      'data-size="32"',
    )
  })
})
