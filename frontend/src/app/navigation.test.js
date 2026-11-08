import { describe, expect, it } from 'vitest'

import { screenForPath, visibleScreens } from './navigation'
import { appPaths, homePath, isScreenAvailable, screens } from './routes'

// Page tickets flip `available` in the real registry as their screens land, so
// these tests use copies with every availability set explicitly.
const withAvailability = available => screens.map(screen => ({ ...screen, available }))
const allPlanned = withAvailability(true)
const nonePlanned = withAvailability(false)
const onlyProfile = screens.map(screen => ({ ...screen, available: screen.key === 'profile' }))

describe('screen registry and navigation', () => {
  it('only links available screens and hides navigation without a user', () => {
    expect(visibleScreens(null, allPlanned)).toEqual([])
    expect(visibleScreens({ role: 'STAFF' }, onlyProfile).map(screen => screen.key)).toEqual(['profile'])
    expect(visibleScreens({ role: 'APPROVER' }, nonePlanned)).toEqual([])
  })

  it('keeps staff features for both roles and approver features for approvers', () => {
    const staff = visibleScreens({ role: 'STAFF' }, allPlanned)
    const approver = visibleScreens({ role: 'APPROVER' }, allPlanned)
    expect(staff.map(screen => screen.key)).toEqual(['dashboard', 'requests', 'profile'])
    expect(approver.map(screen => screen.key)).toEqual(['dashboard', 'requests', 'profile', 'approvals', 'records', 'accounts'])
    expect(staff[1].label).toBe('My leave')
    expect(approver[1].label).toBe('Requests')
    expect(allPlanned[1].label).toBe('My leave')
  })

  it('matches exact and nested paths without matching a partial segment', () => {
    expect(screenForPath('/profile')?.key).toBe('profile')
    expect(screenForPath('/requests/new')?.key).toBe('requestNew')
    expect(screenForPath('/requests/new')?.title).toBe('New request')
    expect(screenForPath(appPaths.requestEdit(5))?.key).toBe('requestEdit')
    expect(screenForPath(appPaths.requestEdit(5))?.title).toBe('Edit request')
    expect(screenForPath('/requests/5/edit/')?.key).toBe('requestEdit')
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
      path: appPaths.requestNew, title: 'New request', nav: false,
    })
    for (const role of ['STAFF', 'APPROVER']) {
      expect(visibleScreens({ role }, allPlanned).map(screen => screen.key)).not.toContain('requestNew')
    }
  })

  it('looks up availability by screen key and rejects unknown screens', () => {
    expect(isScreenAvailable('profile', onlyProfile)).toBe(true)
    expect(isScreenAvailable('requestNew', onlyProfile)).toBe(false)
    expect(isScreenAvailable('unknown', allPlanned)).toBe(false)
    expect(isScreenAvailable('profile')).toBe(true)
  })

  it('keeps existing paths and safely builds an edit path', () => {
    expect(appPaths.signIn).toBe('/sign-in')
    expect(appPaths.profile).toBe('/profile')
    expect(appPaths.requestEdit(12)).toBe('/requests/12/edit')
    expect(appPaths.requestEdit('a/b')).toBe('/requests/a%2Fb/edit')
  })

  it('uses the dashboard as home once it is available, otherwise profile', () => {
    expect(homePath(onlyProfile)).toBe(appPaths.profile)
    expect(homePath(allPlanned)).toBe(appPaths.dashboard)
  })
})
