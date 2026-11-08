import { Button, Card } from '@heroui/react'

import { PageHeader, SkeletonRows, UserAvatar } from '../../components'
import './profile.css'

const roleLabels = { STAFF: 'Staff', APPROVER: 'Approver' }

const fields = [
  ['email', 'Email'],
  ['staff_id', 'Staff ID'],
  ['department', 'Department'],
  ['year_joined', 'Year joined'],
  ['birthday', 'Birthday'],
]

const quotas = [
  ['annual_leave_quota', 'Annual leave', 'annual'],
  ['sick_leave_quota', 'Sick leave', 'sick'],
]

function displayValue(value) {
  return value === undefined || value === null || value === ''
    ? 'Not available'
    : value
}

function hasValue(value) {
  return value !== undefined && value !== null && value !== ''
}

/**
 * #20 supplies the current user and request state from its shared session.
 * This screen does not create another session or cache private user data.
 */
export default function ProfilePage({ user, isPending = false, error, onRetry }) {
  let content

  if (isPending) {
    content = (
      <Card className="profile-card profile-card--flush">
        <SkeletonRows rows={6} />
      </Card>
    )
  } else if (error || !user) {
    const signedOut = error?.code === 'not_authenticated'
    content = (
      <Card className="profile-card profile-state">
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
        <Card className="profile-card">
          <div className="profile-identity">
            <UserAvatar name={user.name} id={user.id} size={32} className="profile-avatar" />
            <div>
              <h2>{displayValue(user.name)}</h2>
              <p>{[roleLabels[user.role], user.department].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          <dl className="profile-fields">
            {fields.map(([key, label]) => (
              <div className="profile-row" key={key}>
                <dt>{label}</dt>
                <dd>{key === 'birthday' && user.birthday
                  ? <time dateTime={user.birthday}>{user.birthday}</time>
                  : displayValue(user[key])}</dd>
              </div>
            ))}
            {roleLabels[user.role] && (
              <div className="profile-row">
                <dt>Role</dt>
                <dd>{roleLabels[user.role]}</dd>
              </div>
            )}
          </dl>
          {user.role !== 'APPROVER' && (
            <p className="profile-note">Need to change something? Ask your Approver to update it.</p>
          )}
        </Card>

        <section aria-labelledby="profile-entitlements-title">
          <Card className="profile-card profile-entitlements">
            <h2 id="profile-entitlements-title">Leave entitlements</h2>
            <dl className="profile-quotas">
              {quotas.map(([key, label, tone]) => (
                <div className="profile-quota" data-tone={tone} key={key}>
                  <dt>{label}</dt>
                  <dd>
                    <span className="profile-quota-value">{displayValue(user[key])}</span>
                    {hasValue(user[key]) && (
                      <span className="profile-quota-unit"> days / year</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="profile-note">Your yearly allowance, not your remaining balance.</p>
          </Card>
        </section>
      </div>
    )
  }

  return (
    <section className="profile-page" aria-label="Profile" aria-busy={isPending}>
      <PageHeader title="Profile" />
      {content}
    </section>
  )
}
