import { Button, Card, Separator } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { queryKeys } from '../../api/query'
import { appPaths, isScreenAvailable } from '../../app/routes'
import { DateTile, EmptyState, PageHeader, SkeletonRows, StatusPill, icons } from '../../components'
import { parseDateParts } from '../../components/DateTile'
import { fetchLeaveHistory } from './historyQuery'
import './leave-history.css'

const typeLabels = { ANNUAL: 'Annual leave', SICK: 'Sick leave' }

function readableDate(value) {
  const parts = parseDateParts(value)
  return parts ? `${parts.day} ${parts.monthLabel} ${parts.year}` : value
}

function RequestRow({ item, onEdit, onCancel, action, onCheckCancel }) {
  const active = action?.id === item.id ? action : null
  const busy = action?.phase === 'pending' || action?.phase === 'checking'
  const checkingStatus = active?.phase === 'uncertain' || active?.phase === 'checking'
  const hasActions = item.can_edit || item.can_cancel || checkingStatus
  return (
    <li>
      <Card className="leave-history-card">
        <Card.Content className="leave-history-card-content">
          <div className="leave-history-row">
            <DateTile date={item.start_date} />
            <div className="leave-history-main">
              <h3>{typeLabels[item.type]}</h3>
              <p className="leave-history-period">
                <time dateTime={item.start_date}>{readableDate(item.start_date)}</time>
                <span aria-hidden="true">–</span>
                <time dateTime={item.end_date}>{readableDate(item.end_date)}</time>
                <span className="leave-history-days">{item.days} {item.days === 1 ? 'day' : 'days'}</span>
              </p>
            </div>
            <StatusPill status={item.status} size="sm" />
          </div>
          {(item.reason || item.approval_comment || hasActions) && <Separator className="leave-history-separator" />}
          {item.reason && <p className="leave-history-note"><strong>Reason:</strong> {item.reason}</p>}
          {item.approval_comment && <p className="leave-history-note"><strong>Approval note:</strong> {item.approval_comment}</p>}
          {hasActions && (
            <div className="leave-history-actions">
              {item.can_edit && <Button size="sm" variant="secondary" isDisabled={!onEdit || busy} onPress={() => onEdit?.(item)}>
                Edit
              </Button>}
              {checkingStatus ? <Button size="sm" variant="secondary" isPending={active.phase === 'checking'} isDisabled={!onCheckCancel || busy} onPress={() => onCheckCancel?.(item)}>
                Check request status
              </Button> : item.can_cancel && <Button size="sm" variant="ghost" isPending={active?.phase === 'pending'} isDisabled={!onCancel || busy} onPress={() => onCancel?.(item)}>
                Cancel request
              </Button>}
            </div>
          )}
          {active?.message && <p className="leave-history-action-feedback" role={active.phase === 'success' ? 'status' : 'alert'}>{active.message}</p>}
        </Card.Content>
      </Card>
    </li>
  )
}

/** #28 can pass mutation handlers; after success it invalidates leaveHistory(user.id). */
export default function LeaveHistoryPage({ user, onEdit, onCancel, action, onCheckCancel }) {
  const history = useQuery({
    queryKey: queryKeys.leaveHistory(user?.id),
    queryFn: fetchLeaveHistory,
    enabled: user?.id != null,
  })
  return <LeaveHistoryView user={user} history={history} onEdit={onEdit} onCancel={onCancel} action={action} onCheckCancel={onCheckCancel} />
}

export function LeaveHistoryView({ user, history, onEdit, onCancel, action, onCheckCancel }) {
  if (user?.id == null) return null
  const items = history.data ?? []
  const canAct = !history.isPending && !history.isError && items.some(item => item.can_edit || item.can_cancel)

  return (
    <section className="leave-history-page" aria-label="My leave" aria-busy={history.isFetching}>
      <PageHeader
        title="My leave"
        description="Your leave requests and their latest status."
        actions={isScreenAvailable('requestNew') && <Link to={appPaths.requestNew} className="leave-history-new-link">New request</Link>}
      />
      <div className="leave-history-toolbar">
        <div>
          <h2>Request history</h2>
          {!history.isPending && !history.isError && <p>{items.length} {items.length === 1 ? 'request' : 'requests'} across all years and statuses</p>}
        </div>
        <div className="leave-history-refresh">
          {history.isFetching && !history.isPending && <span role="status">Updating…</span>}
          {!history.isPending && <Button size="sm" variant="secondary" isDisabled={history.isFetching} onPress={() => history.refetch()}>
            Refresh
          </Button>}
        </div>
      </div>
      {canAct && (!onEdit || !onCancel) && (
        <p className="leave-history-action-note">Editing and cancellation will be available when request actions are added.</p>
      )}
      {history.isPending ? (
        <Card><Card.Content><SkeletonRows rows={4} className="leave-history-skeleton" /></Card.Content></Card>
      ) : history.isError ? (
        <Card className="leave-history-state"><Card.Content>
          <div role="alert">
            <h3>Leave history unavailable</h3>
            <p>We could not load your requests. Please try again.</p>
          </div>
          <Button variant="secondary" onPress={() => history.refetch()}>Try again</Button>
        </Card.Content></Card>
      ) : items.length === 0 ? (
        <Card className="leave-history-state"><Card.Content>
          <EmptyState icon={icons.tray} title="No requests yet" description="Your leave requests will appear here after you submit one." />
        </Card.Content></Card>
      ) : (
        <>
          <ul className="leave-history-list">
            {items.map(item => <RequestRow key={item.id} item={item} onEdit={onEdit} onCancel={onCancel} action={action} onCheckCancel={onCheckCancel} />)}
          </ul>
        </>
      )}
    </section>
  )
}
