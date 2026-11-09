import { Button, Skeleton } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'

import { queryKeys } from '../../api/query'
import { Meter } from '../../components'
import { businessToday } from '../../lib/businessDate'
import { formatPeriod, leaveLabel } from '../../lib/leaveFormat'
import { loadApprovalQueue } from '../approvals/approvalsApi'
import { fetchLeaveHistory } from '../requests/historyQuery'
import ComingUpTile, { upcomingLeave } from './ComingUpTile'
import { RecentLeaveView } from './RecentLeave'
import ReviewTile from './ReviewTile'
import { useDashboardQuery } from './dashboardQuery'
import './dashboard.css'

/** Days still pending in this year, taken from the requests the balance already counts. */
function pendingAnnualDays(history, year) {
  return (history ?? [])
    .filter(item => item.type === 'ANNUAL' && item.status === 'PENDING' && Number(item.start_date.slice(0, 4)) === year)
    .reduce((total, item) => total + item.days, 0)
}

function Figure({ value, unit }) {
  return (
    <p className="ov-figure">
      {/* The key replays a short roll when a refresh brings a new figure. */}
      <span className="ov-figure__value lf-roll" key={value}>{value}</span>
      <span className="ov-figure__unit">{unit}</span>
    </p>
  )
}

function AnnualTile({ data, history }) {
  const { annual_leave_quota: quota, annual_leave_balance: balance, year } = data
  const reserved = Math.max(quota - balance, 0)
  // The server's balance is the truth. Pending days only split what it has already reserved,
  // and until the history has loaded that split is unknown.
  const pending = history ? Math.min(pendingAnnualDays(history, year), reserved) : 0
  const approved = reserved - pending
  return (
    <section className="ov-tile ov-tile--annual" aria-labelledby="ov-annual-title">
      <header className="ov-tile__head">
        <h2 id="ov-annual-title">Annual leave</h2>
        <span className="ov-tile__meta">{year}</span>
      </header>
      <Figure value={balance} unit={`of ${quota} days left`} />
      <Meter total={quota} tone="annual" parts={[{ kind: 'used', value: approved }, { kind: 'pending', value: pending }]} />
      <ul className="ov-legend">
        {history ? <>
          <li data-kind="used">{approved} approved</li>
          <li data-kind="pending">{pending} pending</li>
        </> : <li data-kind="used">{reserved} approved or pending</li>}
        <li data-kind="empty">{balance} left</li>
      </ul>
    </section>
  )
}

function SickTile({ data, quota }) {
  const taken = data.sick_days_taken
  const hasQuota = Number.isSafeInteger(quota)
  return (
    <section className="ov-tile ov-tile--sick" aria-labelledby="ov-sick-title">
      <header className="ov-tile__head">
        <h2 id="ov-sick-title">Sick leave</h2>
        <span className="ov-tile__meta">{data.year}</span>
      </header>
      <Figure value={taken} unit={hasQuota ? `of ${quota} days taken` : `${taken === 1 ? 'day' : 'days'} taken`} />
      {hasQuota && <Meter total={quota} tone="sick" parts={[{ kind: 'used', value: taken }]} />}
      <p className="ov-tile__note">Approved days through today. Future days are not counted.</p>
    </section>
  )
}

function SummaryLoading({ isApprover }) {
  return (
    <div className="ov-summary-loading" role="status" aria-label="Loading leave summary" data-approver={isApprover}>
      {['annual', 'sick'].map(key => (
        <div className="ov-tile" key={key} aria-hidden="true">
          <Skeleton className="h-4 w-24 rounded-md" />
          <Skeleton className="h-10 w-32 rounded-lg" />
          <Skeleton className="h-2 w-full rounded-full" />
        </div>
      ))}
    </div>
  )
}

function SummaryError({ onRetry }) {
  return (
    <div className="ov-tile ov-tile--error">
      <div role="alert">
        <h2>Leave summary unavailable</h2>
        <p>We could not load your current figures. Please try again.</p>
      </div>
      <Button variant="secondary" onPress={onRetry}>Try again</Button>
    </div>
  )
}

/** One line that says what matters first: decisions for the Approver, next leave for Staff. */
function headline({ isApprover, pendingCount, next }) {
  if (isApprover && pendingCount != null) {
    if (pendingCount === 0) return 'No requests need your decision.'
    return `${pendingCount} ${pendingCount === 1 ? 'request needs' : 'requests need'} your decision.`
  }
  if (next) return `Your next leave: ${leaveLabel(next.type).toLowerCase()}, ${formatPeriod(next)}.`
  return 'Your leave at a glance.'
}

export function DashboardSummary({ user }) {
  const dashboard = useDashboardQuery(user)
  const history = useQuery({
    queryKey: queryKeys.leaveHistory(user?.id),
    queryFn: fetchLeaveHistory,
    enabled: user?.id != null,
  })
  const queue = useQuery({
    queryKey: queryKeys.approvals(user?.id),
    queryFn: ({ signal }) => loadApprovalQueue(signal),
    enabled: user?.role === 'APPROVER',
  })
  return <DashboardSummaryView user={user} dashboard={dashboard} history={history} queue={queue} />
}

export function DashboardSummaryView({ user, dashboard, history, queue }) {
  if (user?.id == null) return null

  const isApprover = user.role === 'APPROVER'
  const today = dashboard.data?.business_date ?? businessToday()
  const refreshing = dashboard.isFetching || history.isFetching || Boolean(isApprover && queue?.isFetching)
  const next = upcomingLeave(history.data, today)[0]
  const pendingCount = dashboard.data?.pending_application_count ?? queue?.data?.length

  function refresh() {
    dashboard.refetch()
    history.refetch()
    if (isApprover) queue?.refetch()
  }

  return (
    <section className="ov" aria-label="Overview" aria-busy={refreshing}>
      <header className="ov-head">
        <div>
          <h1 className="lf-title">Overview</h1>
          <p className="ov-head__line" data-attention={isApprover && pendingCount > 0}>
            {headline({ isApprover, pendingCount, next })}
          </p>
        </div>
        <div className="ov-refresh">
          {refreshing && !dashboard.isPending && <span role="status">Updating…</span>}
          {!dashboard.isPending && !dashboard.isError && (
            <Button size="sm" variant="secondary" isDisabled={refreshing} onPress={refresh}>Refresh</Button>
          )}
        </div>
      </header>

      <div className="ov-grid" data-role={isApprover ? 'approver' : 'staff'}>
        {isApprover && <ReviewTile queue={queue} today={today} />}
        {dashboard.isPending ? <SummaryLoading isApprover={isApprover} />
          : dashboard.isError ? <SummaryError onRetry={() => dashboard.refetch()} />
            : <>
              <AnnualTile data={dashboard.data} history={history.data} />
              <SickTile data={dashboard.data} quota={user.sick_leave_quota} />
            </>}
        <RecentLeaveView history={history} />
        <ComingUpTile history={history} today={today} />
      </div>
    </section>
  )
}
