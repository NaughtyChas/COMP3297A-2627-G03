import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import DateTile, { parseDateParts } from './DateTile'

describe('DateTile', () => {
  it('reads the date string field by field', () => {
    expect(parseDateParts('2026-11-16')).toEqual({
      year: 2026,
      month: 11,
      day: 16,
      monthLabel: 'Nov',
    })
    // Edges that a UTC Date conversion would shift in some timezones.
    expect(parseDateParts('2026-01-01')).toMatchObject({ month: 1, day: 1 })
    expect(parseDateParts('2026-12-31')).toMatchObject({ month: 12, day: 31 })
  })

  it('rejects anything that is not YYYY-MM-DD', () => {
    const bad = ['', null, undefined, '2026-13-01', '2026-00-10', '2026-11-32', '16/11/2026', '2026-1-5']
    for (const value of bad) expect(parseDateParts(value)).toBeNull()
  })

  it('shows the month and day and keeps the full date for screen readers', () => {
    const html = renderToStaticMarkup(<DateTile date="2026-11-09" />)
    expect(html).toContain('dateTime="2026-11-09"')
    expect(html).toContain('>Nov<')
    expect(html).toContain('>9<')
    expect(html).toContain('9 Nov 2026')
    expect(html).not.toContain('data-soon')
  })

  it('marks a tile that starts soon', () => {
    expect(renderToStaticMarkup(<DateTile date="2026-11-09" soon />)).toContain('data-soon="true"')
  })

  it('renders a placeholder for an invalid date', () => {
    const html = renderToStaticMarkup(<DateTile date="nope" />)
    expect(html).toContain('Date unavailable')
    expect(html).not.toContain('dateTime')
  })
})
