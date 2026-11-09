import { Button } from '@heroui/react'

import { Meter, SkeletonRows, UserAvatar } from '../../components'
import { ROLE_LABELS, formatDate } from '../../lib/leaveFormat'
import './profile.css'

const fields = [
  ['email', 'Email'],
  ['staff_id', 'Staff ID'],
  ['department', 'Department'],
  ['year_joined', 'Year joined'],
  ['birthday', 'Birthday'],
]

function displayValue(value) {
  return value === undefined || value === null || value === ''
    ? 'Not available'
    : value
}

function hasValue(value) {
  return value !== undefined && value !== null && value !== ''
}

function Entitlement({ label, tone, quota, used, usedText }) {
  return (
    <div className="profile-quota" data-tone={tone}>
      <dt>{label}</dt>
      <dd>
        {usedText && <span className="profile-quota-used">{usedText}</span>}
        <span className="profile-quota-value">{displayValue(quota)}</span>
        {hasValue(quota) && <span className="profile-quota-unit"> days / year</span>}
      </dd>
      {hasValue(quota) && used != null && <Meter total={quota} tone={tone} parts={[{ kind: 'used', value: used }]} />}
    </div>
  )
}

/**
 * The shared session supplies the current user and request state. `summary` is the dashboard
 * response when it has loaded; quotas still show without it.
 */
export default function ProfilePage({ user, summary, isPending = false, error, onRetry }) {
  let content

  if (isPending) {
    content = (
      <div className="profile-card profile-card--flush">
        <SkeletonRows rows={6} />
      </div>
    )
  } else if (error || !user) {
    const signedOut = error?.code === 'not_authenticated'
    content = (
      <div className="profile-card profile-state">
        <div role="alert">
          <h2>{signedOut ? 'Sign in to view your profile' : 'Your profile could not be loaded'}</h2>
          <p>{signedOut
            ? 'Your session may have ended. Please sign in again.'
            : 'Please try again. If the problem continues, contact your approver.'}</p>
        </div>
        {!signedOut && onRetry && <Button variant="secondary" onPress={onRetry}>Try again</Button>}
      </div>
    )
  } else {
    const annualUsed = summary && hasValue(user.annual_leave_quota)
      ? Math.max(user.annual_leave_quota - summary.annual_leave_balance, 0) : null
    content = (
      <>
        <header className="profile-identity">
          <UserAvatar name={user.name} id={user.id} size={56} />
          <div>
            <h1 className="lf-title">{displayValue(user.name)}</h1>
            <p>{[ROLE_LABELS[user.role], user.department].filter(Boolean).join(' · ')}</p>
          </div>
        </header>
        <div className="profile-layout">
          <div className="profile-card">
            <dl className="profile-fields">
              {fields.map(([key, label]) => (
                <div className="profile-row" key={key}>
                  <dt>{label}</dt>
                  <dd>{key === 'birthday' && user.birthday
                    ? <time dateTime={user.birthday}>{formatDate(user.birthday)}</time>
                    : displayValue(user[key])}</dd>
                </div>
              ))}
              {ROLE_LABELS[user.role] && (
                <div className="profile-row">
                  <dt>Role</dt>
                  <dd>{ROLE_LABELS[user.role]}</dd>
                </div>
              )}
            </dl>
            {user.role !== 'APPROVER' && (
              <p className="profile-note">Need to change something? Ask your Approver to update it.</p>
            )}
          </div>

          <section className="profile-card profile-entitlements" aria-labelledby="profile-entitlements-title">
            <h2 id="profile-entitlements-title">Entitlements{summary ? ` for ${summary.year}` : ''}</h2>
            <dl className="profile-quotas">
              <Entitlement
                label="Annual leave"
                tone="annual"
                quota={user.annual_leave_quota}
                used={annualUsed}
                usedText={summary ? `${summary.annual_leave_balance} left of` : ''}
              />
              <Entitlement
                label="Sick leave"
                tone="sick"
                quota={user.sick_leave_quota}
                used={summary?.sick_days_taken}
                usedText={summary ? `${summary.sick_days_taken} taken of` : ''}
              />
            </dl>
          </section>
        </div>
      </>
    )
  }

  return (
    <section className="profile-page" aria-label="Profile" aria-busy={isPending}>
      {content}
    </section>
  )
}
