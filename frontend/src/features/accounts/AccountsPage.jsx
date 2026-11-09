import { Button } from '@heroui/react'

import { PageHeader, SkeletonRows, UserAvatar } from '../../components'
import { formatDate, ROLE_LABELS } from '../../lib/leaveFormat'
import './accounts.css'

export const displayValue = value => value === undefined || value === null || value === '' ? 'Not available' : value

const detailFields = [
  ['email', 'Email address'], ['birthday', 'Birthday'], ['staff_id', 'Staff ID'],
  ['department', 'Department'], ['year_joined', 'Year joined'], ['role', 'Role'],
]

/** Read-only details of one account, shown in the drawer. Never shows password data. */
export function AccountDetails({ account }) {
  return (
    <dl className="ac-details">
      {detailFields.map(([key, label]) => (
        <div key={key}>
          <dt>{label}</dt>
          <dd>{key === 'birthday' && account.birthday
            ? <time dateTime={account.birthday}>{formatDate(account.birthday)}</time>
            : key === 'role' ? ROLE_LABELS[account.role] ?? 'Account'
              : displayValue(account[key])}</dd>
        </div>
      ))}
    </dl>
  )
}

function AccountRow({ account, viewer, onSelect }) {
  return (
    <tr>
      <th scope="row">
        <button type="button" className="ac-row__open" aria-haspopup="dialog" onClick={() => onSelect?.(account.id)}>
          <UserAvatar id={account.id} name={account.name} size={32} />
          <span className="ac-row__who">
            <strong>{displayValue(account.name)}{account.id === viewer.id && <span className="lf-you">You</span>}</strong>
            <small>{displayValue(account.email)}</small>
          </span>
        </button>
      </th>
      <td data-label="Staff ID">{displayValue(account.staff_id)}</td>
      <td data-label="Department">{displayValue(account.department)}</td>
      <td data-label="Joined">{displayValue(account.year_joined)}</td>
      <td data-label="Role"><span className="ac-role" data-role={account.role}>{ROLE_LABELS[account.role] ?? 'Account'}</span></td>
    </tr>
  )
}

/** Display only: the owner supplies identity, data, selection and request state. */
export default function AccountsPage({
  viewer, accounts = [], onSelect, isPending = false, error, onRetry, actions, notice,
}) {
  // Never render supplied private data when identity or permission is absent.
  const signedOut = !viewer || error?.code === 'not_authenticated'
  const forbidden = viewer?.role !== 'APPROVER' || error?.code === 'permission_denied'
  let content

  if (signedOut || forbidden) {
    content = <div className="ac-card ac-state">
      <div role="alert">
        <h2>{signedOut ? 'Sign in to view accounts' : 'Account management is for the Approver'}</h2>
        <p>{signedOut ? 'Your session may have ended. Please sign in again.' : 'You can view your own details on your Profile.'}</p>
      </div>
    </div>
  } else if (isPending) {
    content = <div className="ac-card" role="status" aria-label="Loading accounts"><SkeletonRows rows={5} /></div>
  } else if (error) {
    content = <div className="ac-card ac-state">
      <div role="alert"><h2>Accounts could not be loaded</h2><p>Please try again.</p></div>
      {onRetry && <Button variant="secondary" onPress={onRetry}>Try again</Button>}
    </div>
  } else if (!accounts.length) {
    content = <div className="ac-card ac-state">
      <h2>No accounts to display</h2><p role="status">No accounts were returned.</p>
    </div>
  } else {
    content = <div className="ac-card">
      <table className="ac-table">
        <caption className="sr-only">Accounts</caption>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Staff ID</th>
            <th scope="col">Department</th>
            <th scope="col">Joined</th>
            <th scope="col">Role</th>
          </tr>
        </thead>
        <tbody>
          {accounts.map(account => (
            <AccountRow key={account.id} account={account} viewer={viewer} onSelect={onSelect} />
          ))}
        </tbody>
      </table>
    </div>
  }

  const canList = !signedOut && !forbidden && !isPending && !error
  return (
    <section className="ac-page" aria-label="Account management" aria-busy={isPending}>
      <PageHeader
        title="Accounts"
        description={canList ? `${accounts.length} ${accounts.length === 1 ? 'account' : 'accounts'}` : undefined}
        actions={actions}
      />
      {notice}
      {content}
    </section>
  )
}
