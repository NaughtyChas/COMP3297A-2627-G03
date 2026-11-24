import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import StatusPill from './StatusPill'

const render = status => renderToStaticMarkup(<StatusPill status={status} />)

describe('StatusPill', () => {
  it.each([
    ['PENDING', 'Pending', 'chip--warning'],
    ['APPROVED', 'Approved', 'chip--success'],
    ['AUTO_APPROVED', 'Auto-approved', 'chip--success'],
    ['REJECTED', 'Rejected', 'chip--danger'],
    ['CANCELLED', 'Cancelled', 'chip--default'],
  ])('shows %s as %s with its own colour', (status, label, colorClass) => {
    const html = render(status)
    expect(html).toContain(`>${label}<`)
    expect(html).toContain(colorClass)
    expect(html).toContain(`data-status="${status}"`)
  })

  it('still shows an unknown status, in the neutral style', () => {
    const html = render('ON_HOLD')
    expect(html).toContain('>ON_HOLD<')
    expect(html).toContain('chip--default')
    expect(html).toContain('data-status="ON_HOLD"')
  })
})
