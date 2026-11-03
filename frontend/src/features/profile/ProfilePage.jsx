import { Button, Card } from '@heroui/react'

import './profile.css'

const fields = [
  ['name', 'Full name'],
  ['email', 'Email address'],
  ['birthday', 'Birthday'],
  ['staff_id', 'Staff ID'],
  ['department', 'Department'],
  ['year_joined', 'Year joined'],
]

function displayValue(value) {
  return value === undefined || value === null || value === ''
    ? 'Not available'
    : value
}

/**
 * #20 supplies the current user and request state from its shared session.
 * This screen does not create another session or cache private user data.
 */
export default function ProfilePage({ user, isPending = false, error, onRetry }) {
  let content

  if (isPending) {
    content = <p className="profile-state" role="status">Loading your profile…</p>
  } else if (error || !user) {
    const signedOut = error?.code === 'not_authenticated'
    content = (
      <Card className="profile-state">
        <Card.Content>
          <div role="alert">
            <h2>{signedOut ? 'Sign in to view your profile' : 'Your profile could not be loaded'}</h2>
            <p>{signedOut
              ? 'Your session may have ended. Please sign in again.'
              : 'Please try again. If the problem continues, contact your approver.'}</p>
          </div>
          {!signedOut && onRetry && <Button variant="secondary" onPress={onRetry}>Try again</Button>}
        </Card.Content>
      </Card>
    )
  } else {
    content = (
      <div className="profile-layout">
        <Card className="profile-details">
          <Card.Header>
            <h2>Personal information</h2>
            <Card.Description>Your details as held in your staff account.</Card.Description>
          </Card.Header>
          <Card.Content>
            <dl className="profile-fields">
              {fields.map(([key, label]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{key === 'birthday' && user.birthday
                    ? <time dateTime={user.birthday}>{user.birthday}</time>
                    : displayValue(user[key])}</dd>
                </div>
              ))}
            </dl>
          </Card.Content>
          <Card.Footer>
            <p className="profile-note">Need to update your details? Contact your approver.</p>
          </Card.Footer>
        </Card>

        <section className="profile-entitlements" aria-labelledby="profile-entitlements-title">
          <h2 id="profile-entitlements-title">Leave entitlements</h2>
          <p className="profile-note">Your allowance for each calendar year.</p>
          <dl className="profile-quotas">
            {[
              ['annual_leave_quota', 'Annual leave'],
              ['sick_leave_quota', 'Sick leave'],
            ].map(([key, label]) => (
              <Card className="profile-quota" key={key}>
                <dt>{label}</dt>
                <dd>
                  <span className="profile-quota-value">{displayValue(user[key])}</span>
                  {user[key] !== undefined && user[key] !== null && user[key] !== '' && (
                    <span className="profile-quota-unit"> days / year</span>
                  )}
                </dd>
              </Card>
            ))}
          </dl>
          <p className="profile-note">These are your annual entitlements. Check the dashboard for your remaining balance.</p>
        </section>
      </div>
    )
  }

  return (
    <section className="profile-page" aria-labelledby="profile-title" aria-busy={isPending}>
      <header className="profile-heading">
        <p className="eyebrow">YOUR ACCOUNT</p>
        <h1 id="profile-title">My profile</h1>
        <p>Your personal information and yearly leave allowances, in one place.</p>
      </header>
      {content}
    </section>
  )
}
