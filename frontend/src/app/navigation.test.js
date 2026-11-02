import { describe, expect, it } from 'vitest'

import { screenForPath, visibleScreens } from './navigation'
import { appPaths, homePath, isScreenAvailable, previewPaths, screens } from './routes'

const plannedScreens = screens.map(screen => ({ ...screen, available: true }))

describe('screen registry and navigation', () => {
  it('only links implemented screens and hides navigation without a user', () => {
    expect(visibleScreens(null)).toEqual([])
    expect(visibleScreens({ role: 'STAFF' }).map(screen => screen.key)).toEqual(['profile'])
    expect(visibleScreens({ role: 'APPROVER' }).map(screen => screen.key)).toEqual(['profile'])
  })

  it('keeps staff features for both roles and approver features for approvers', () => {
    const staff = visibleScreens({ role: 'STAFF' }, plannedScreens)
    const approver = visibleScreens({ role: 'APPROVER' }, plannedScreens)
    expect(staff.map(screen => screen.key)).toEqual(['dashboard', 'requests', 'profile'])
    expect(approver.map(screen => screen.key)).toEqual(['dashboard', 'requests', 'profile', 'approvals', 'records', 'accounts'])
    expect(staff[1].label).toBe('My leave')
    expect(approver[1].label).toBe('Requests')
    expect(plannedScreens[1].label).toBe('My leave')
  })

  it('matches exact and nested paths without matching a partial segment', () => {
    expect(screenForPath('/profile')?.key).toBe('profile')
    expect(screenForPath('/requests/new')?.key).toBe('requestNew')
    expect(screenForPath('/requests/new')?.title).toBe('New request')
    expect(screenForPath(appPaths.requestEdit(5))?.key).toBe('requests')
    expect(screenForPath(appPaths.requestEdit(5))?.title).toBe('My leave')
    expect(screenForPath('/requests/5/edit/')?.key).toBe('requests')
    expect(screenForPath('/requests-extra')).toBeUndefined()
    expect(screenForPath('/unknown')).toBeUndefined()
  })

  it('prefers a specific nested screen without reordering the registry', () => {
    const order = screens.map(screen => screen.key)
    expect(screenForPath('/requests/new/')?.key).toBe('requestNew')
    expect(screens.map(screen => screen.key)).toEqual(order)
  })

  it('keeps the new-request action out of navigation even when available', () => {
    expect(screens.find(screen => screen.key === 'requestNew')).toMatchObject({
      path: appPaths.requestNew, title: 'New request', nav: false, available: false,
    })
    for (const role of ['STAFF', 'APPROVER']) {
      expect(visibleScreens({ role }, plannedScreens).map(screen => screen.key)).not.toContain('requestNew')
    }
  })

  it('looks up availability by screen key and rejects unknown screens', () => {
    expect(isScreenAvailable('profile')).toBe(true)
    expect(isScreenAvailable('requestNew')).toBe(false)
    expect(isScreenAvailable('unknown')).toBe(false)
  })

  it('keeps existing paths and safely builds an edit path', () => {
    expect(appPaths.signIn).toBe('/sign-in')
    expect(appPaths.profile).toBe('/profile')
    expect(appPaths.requestEdit(12)).toBe('/requests/12/edit')
    expect(appPaths.requestEdit('a/b')).toBe('/requests/a%2Fb/edit')
    expect(previewPaths).toEqual({ profile: '/_dev/profile', signIn: '/_dev/sign-in' })
  })

  it('uses profile until the dashboard is available', () => {
    expect(homePath()).toBe(appPaths.profile)
    const dashboard = screens.find(screen => screen.key === 'dashboard')
    try {
      dashboard.available = true
      expect(homePath()).toBe(appPaths.dashboard)
    } finally {
      dashboard.available = false
    }
  })
})
