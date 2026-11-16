import { useEffect, useId, useMemo, useState } from 'react'
import { Button, Chip, Label, ListBox, SearchField, Select } from '@heroui/react'

import { Icon } from '../components'
import {
  actors, getMockState, listEndpoints, resetMockState, setActor, setOverride, subscribe,
} from './state'
import './mockPanel.css'

const DEFAULT_KEY = '__default__'

/** Keep the endpoints whose key or scenario names contain every word typed, and group them by path. */
export function groupEndpoints(endpoints, query = '') {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const groups = new Map()
  for (const endpoint of endpoints) {
    const haystack = [endpoint.key, ...endpoint.scenarios.map(scenario => scenario.name)].join(' ').toLowerCase()
    if (!words.every(word => haystack.includes(word))) continue
    if (!groups.has(endpoint.path)) groups.set(endpoint.path, [])
    groups.get(endpoint.path).push(endpoint)
  }
  return [...groups].map(([path, items]) => ({ path, items }))
}

function ScenarioSelect({ endpoint, value, onChange }) {
  return (
    <Select
      className="mock-panel__select"
      fullWidth
      aria-label={`Scenario for ${endpoint.key}`}
      value={value ?? DEFAULT_KEY}
      onChange={key => onChange(key === DEFAULT_KEY ? null : String(key))}
    >
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover className="mock-panel__popover">
        <ListBox>
          <ListBox.Item id={DEFAULT_KEY} textValue="Default">
            Default
            <ListBox.ItemIndicator />
          </ListBox.Item>
          {endpoint.scenarios.map(scenario => (
            <ListBox.Item
              key={scenario.name}
              id={scenario.name}
              textValue={`${scenario.name} ${scenario.status}`}
            >
              <span className="mock-panel__option">
                <span className="mock-panel__option-name">{scenario.name}</span>
                <span className="mock-panel__option-status">
                  {scenario.planned ? `${scenario.status} planned` : scenario.status}
                </span>
              </span>
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  )
}

/**
 * Developer tool for `npm run dev:mock`: pick who you are and force a contract scenario per
 * endpoint. It is a non-modal overlay, collapsed to a pill so it never blocks the app.
 * `defaultOpen` exists for tests and screenshots.
 */
export default function MockPanel({ queryClient, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  const [state, setState] = useState(getMockState)
  const [query, setQuery] = useState('')
  const panelId = useId()
  const endpoints = useMemo(() => listEndpoints(), [])
  const groups = useMemo(() => groupEndpoints(endpoints, query), [endpoints, query])
  const activeCount = Object.keys(state.overrides).length

  useEffect(() => {
    setState(getMockState())
    return subscribe(setState)
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = event => {
      // Escape also closes an open select; only collapse the panel when none is open.
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[data-trigger="Select"][aria-expanded="true"]')) setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  // Change the mock state first, then make every query refetch against it.
  function apply(change) {
    change()
    queryClient.invalidateQueries()
  }

  return (
    <div className="mock-panel" data-open={open}>
      {open && (
        <section id={panelId} className="mock-panel__body" aria-label="Mock data controls">
          <header className="mock-panel__header">
            <h2>Mock data</h2>
            <Button size="sm" variant="ghost" isIconOnly aria-label="Close mock data panel" onPress={() => setOpen(false)}>
              <Icon name="close" size={14} />
            </Button>
          </header>

          <div className="mock-panel__scroll">
            <Select
              className="mock-panel__field"
              fullWidth
              value={state.actor}
              onChange={key => apply(() => setActor(String(key)))}
            >
              <Label>Who you are</Label>
              <Select.Trigger>
                <Select.Value />
                <Select.Indicator />
              </Select.Trigger>
              <Select.Popover className="mock-panel__popover">
                <ListBox>
                  {actors.map(actor => (
                    <ListBox.Item key={actor.key} id={actor.key} textValue={actor.label}>
                      {actor.label}
                      <ListBox.ItemIndicator />
                    </ListBox.Item>
                  ))}
                </ListBox>
              </Select.Popover>
            </Select>

            <section className="mock-panel__section" aria-labelledby={`${panelId}-scenarios`}>
              <div className="mock-panel__section-head">
                <h3 id={`${panelId}-scenarios`}>Scenario overrides</h3>
                <Button
                  size="sm"
                  variant="secondary"
                  isDisabled={activeCount === 0 && state.actor === 'anonymous'}
                  onPress={() => apply(resetMockState)}
                >
                  Reset all
                </Button>
              </div>
              <SearchField
                className="mock-panel__search"
                fullWidth
                aria-label="Search endpoints"
                value={query}
                onChange={setQuery}
              >
                <SearchField.Group>
                  <SearchField.SearchIcon />
                  <SearchField.Input placeholder="Search endpoints or scenarios" />
                  <SearchField.ClearButton />
                </SearchField.Group>
              </SearchField>

              {groups.length === 0 ? (
                <p className="mock-panel__empty" role="status">No endpoints match.</p>
              ) : (
                <ul className="mock-panel__groups">
                  {groups.map(group => (
                    <li key={group.path} className="mock-panel__group">
                      <p className="mock-panel__path">{group.path}</p>
                      <ul className="mock-panel__rows">
                        {group.items.map(endpoint => (
                          <li key={endpoint.key} className="mock-panel__row">
                            <div className="mock-panel__row-label">
                              <span className="mock-panel__method" data-method={endpoint.method}>{endpoint.method}</span>
                              {endpoint.status === 'planned' && <span className="mock-panel__planned">planned</span>}
                            </div>
                            <ScenarioSelect
                              endpoint={endpoint}
                              value={state.overrides[endpoint.key]}
                              onChange={name => apply(() => setOverride(endpoint.key, name))}
                            />
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <p className="mock-panel__note">Responses come from Agents/contract. Saving does not change later reads.</p>
        </section>
      )}

      <Button
        className="mock-panel__pill"
        size="sm"
        variant="secondary"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onPress={() => setOpen(value => !value)}
      >
        Mock data
        {activeCount > 0 && (
          <Chip size="sm" color="accent" variant="primary" className="mock-panel__count">
            <Chip.Label aria-label={`${activeCount} active overrides`}>{activeCount}</Chip.Label>
          </Chip>
        )}
      </Button>
    </div>
  )
}
