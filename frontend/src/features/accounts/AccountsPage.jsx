import { Button, Card } from '@heroui/react'

import './accounts.css'

const fields = [
  ['name', 'Full name'], ['email', 'Email address'], ['birthday', 'Birthday'],
  ['staff_id', 'Staff ID'], ['department', 'Department'], ['year_joined', 'Year joined'],
]
const roleLabels = { STAFF: 'Staff', APPROVER: 'Approver' }
const displayValue = value => value === undefined || value === null || value === '' ? 'Not available' : value

/** Display only: the owner supplies identity, data, selection and request state. */
export default function AccountsPage({
  viewer, accounts = [], selectedId = null, onSelect, isPending = false, error, onRetry,
}) {
  // Never render supplied private data when identity or permission is absent.
  const signedOut = !viewer || error?.code === 'not_authenticated'
  const forbidden = viewer?.role !== 'APPROVER' || error?.code === 'permission_denied'
  const selected = accounts.find(account => account.id === selectedId)
  let content

  if (signedOut || forbidden) {
    content = <Card className="accounts-state"><Card.Content>
      <div role="alert">
        <h2>{signedOut ? 'Sign in to view accounts' : 'Account management is for the Approver'}</h2>
        <p>{signedOut ? 'Your session may have ended. Please sign in again.' : 'You can view your own details on My profile.'}</p>
      </div>
    </Card.Content></Card>
  } else if (isPending) {
    content = <Card className="accounts-state"><Card.Content>
      <p role="status">Loading accounts…</p>
    </Card.Content></Card>
  } else if (error) {
    content = <Card className="accounts-state"><Card.Content>
      <div role="alert"><h2>Accounts could not be loaded</h2><p>Please try again.</p></div>
      {onRetry && <Button variant="secondary" onPress={onRetry}>Try again</Button>}
    </Card.Content></Card>
  } else if (!accounts.length) {
    content = <Card className="accounts-state"><Card.Content>
      <h2>No accounts to display</h2><p role="status">No accounts were returned.</p>
    </Card.Content></Card>
  } else {
    content = <div className="accounts-layout">
      <Card className="accounts-list-card">
        <Card.Header>
          <h2 id="accounts-list-title">Accounts <span className="accounts-count">{accounts.length}</span></h2>
          <Card.Description>Select an account to view its details.</Card.Description>
        </Card.Header>
        <Card.Content>
          <ul className="accounts-list" aria-labelledby="accounts-list-title">
            {accounts.map(account => <li key={account.id}>
              <button
                type="button"
                className="accounts-select"
                aria-pressed={account.id === selected?.id}
                aria-controls="account-details"
                onClick={() => onSelect?.(account.id)}
              >
                <span className="accounts-name">{displayValue(account.name)}{account.id === viewer.id && <span className="accounts-you">You</span>}</span>
                <span className="accounts-meta">{displayValue(account.staff_id)} · {displayValue(account.department)}</span>
                <span className="accounts-email">{displayValue(account.email)}</span>
              </button>
            </li>)}
          </ul>
        </Card.Content>
      </Card>
      <Card className="accounts-details-card" id="account-details">
        {selected ? <>
          <Card.Header>
            <p className="accounts-role">{roleLabels[selected.role] || 'Account'}{selected.id === viewer.id ? ' · Your account' : ''}</p>
            <h2>{displayValue(selected.name)}</h2>
            <Card.Description>Personal information</Card.Description>
          </Card.Header>
          <Card.Content>
            <dl className="accounts-fields">
              {fields.map(([key, label]) => <div key={key}>
                <dt>{label}</dt>
                <dd>{key === 'birthday' && selected.birthday
                  ? <time dateTime={selected.birthday}>{selected.birthday}</time>
                  : displayValue(selected[key])}</dd>
              </div>)}
            </dl>
          </Card.Content>
        </> : <Card.Content className="accounts-selection-prompt">
          <h2>Select an account</h2><p>Choose an account from the list to view its personal information.</p>
        </Card.Content>}
      </Card>
      <p className="accounts-announcement" role="status" aria-atomic="true">
        {selected ? `Showing details for ${displayValue(selected.name)}.` : 'No account selected.'}
      </p>
    </div>
  }

  return <section className="accounts-page" aria-labelledby="accounts-title" aria-busy={isPending}>
    <header className="accounts-heading">
      <p className="eyebrow">PEOPLE</p>
      <h1 id="accounts-title">Account management</h1>
      <p>View the staff accounts in your workspace.</p>
    </header>
    {content}
  </section>
}
