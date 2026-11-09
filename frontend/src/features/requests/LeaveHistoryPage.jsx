import { useState } from 'react'
import { Button } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'

import { queryKeys } from '../../api/query'
import { DateTile, EmptyState, Icon, PageHeader, RequestDialog, STATUS_LABELS, SkeletonRows, StatusPill, icons } from '../../components'
import { businessToday } from '../../lib/businessDate'
import { formatDate, formatDays, formatPeriod, leaveLabel } from '../../lib/leaveFormat'
import { fetchLeaveHistory } from './historyQuery'
import { STATUS_FILTERS, countByStatus, groupRequests } from './historyGroups'
import './requests.css'

function StatusChips({ value, counts, onChange }) {
  return (
    <div className="lh-chips" role="group" aria-label="Filter by status">
      {STATUS_FILTERS.map(status => (
        <button type="button" className="lh-chip" key={status} aria-pressed={value === status} onClick={() => onChange(status)}>
          {status === 'ALL' ? 'All' : STATUS_LABELS[status]}
          <span>{counts[status]}</span>
        </button>
      ))}
    </div>
  )
}

/** What a running or unconfirmed cancellation allows on one request. */
function actionState(action, item) {
  const active = action?.id === item.id ? action : null
  return {
    active,
    busy: action?.phase === 'pending' || action?.phase === 'checking',
    checkingStatus: active?.phase === 'uncertain' || active?.phase === 'checking',
  }
}

function RequestRow({ item, isHighlighted, action, onOpen, onEdit, onCancel, onCheckCancel }) {
  const { active, busy, checkingStatus } = actionState(action, item)
  return (
    <li className="lh-row" data-request-id={item.id} data-highlight={isHighlighted || undefined}>
      <DateTile date={item.start_date} />
      <div className="lh-row__main">
        <button type="button" className="lh-row__title" onClick={() => onOpen(item)}>
          <strong>{leaveLabel(item.type)}</strong> · {formatPeriod(item)} · {formatDays(item.days)}
        </button>
        <p className="lh-row__meta">
          {item.reason && <>{item.reason} · </>}
          <span>Submitted {formatDate(item.created_at.slice(0, 10))}</span>
        </p>
        {item.approval_comment && (
          <p className="lh-row__comment"><Icon name="comment" size={14} /><span><strong>Approver:</strong> {item.approval_comment}</span></p>
        )}
        {active?.message && (
          <p className="lh-row__feedback" data-phase={active.phase} role={active.phase === 'success' ? 'status' : 'alert'}>{active.message}</p>
        )}
        {checkingStatus && (
          <Button className="lh-row__check" size="sm" variant="secondary" isPending={active.phase === 'checking'} isDisabled={busy} onPress={() => onCheckCancel?.(item)}>
            Check request status
          </Button>
        )}
      </div>
      <div className="lh-row__status"><StatusPill status={item.status} /></div>
      <div className="lh-row__actions">
        {item.can_edit && (
          // An uncertain cancellation may have gone through, so the row waits for the check.
          <Button isIconOnly size="sm" variant="ghost" aria-label="Edit" isDisabled={busy || checkingStatus} onPress={() => onEdit?.(item)}>
            <Icon name="edit" size={16} />
          </Button>
        )}
        {!checkingStatus && item.can_cancel && (
          <Button isIconOnly size="sm" variant="ghost" aria-label="Cancel request" isPending={active?.phase === 'pending'} isDisabled={busy} onPress={() => onCancel?.(item)}>
            <Icon name="cancelLeave" size={16} />
          </Button>
        )}
      </div>
    </li>
  )
}

function OwnerFooter({ item, action, onEdit, onCancel, onCheckCancel, onClose }) {
  const { active, busy, checkingStatus } = actionState(action, item)
  const waiting = item.status === 'PENDING'
  return (
    <div className="lh-owner">
      {active?.message
        ? <p data-phase={active.phase} role={active.phase === 'success' ? 'status' : 'alert'}>{active.message}</p>
        : <p>{waiting ? 'Waiting for a decision from your Approver.' : item.can_cancel ? 'You can still cancel this leave.' : 'Nothing more to do on this request.'}</p>}
      {(item.can_edit || item.can_cancel || checkingStatus) && (
        <div className="lh-owner__actions">
          {checkingStatus ? (
            <Button variant="secondary" isPending={active.phase === 'checking'} isDisabled={busy} onPress={() => onCheckCancel?.(item)}>Check request status</Button>
          ) : item.can_cancel && (
            <Button variant="secondary" isDisabled={busy} onPress={() => { onClose(); onCancel?.(item) }}>Cancel request</Button>
          )}
          {item.can_edit && <Button isDisabled={busy || checkingStatus} onPress={() => onEdit?.(item)}>Edit</Button>}
        </div>
      )}
    </div>
  )
}

export default function LeaveHistoryPage({ user, onEdit, onCancel, action, onCheckCancel, highlightId }) {
  const history = useQuery({
    queryKey: queryKeys.leaveHistory(user?.id),
    queryFn: fetchLeaveHistory,
    enabled: user?.id != null,
  })
  return <LeaveHistoryView user={user} history={history} onEdit={onEdit} onCancel={onCancel} action={action} onCheckCancel={onCheckCancel} highlightId={highlightId} />
}

export function LeaveHistoryView({ user, history, onEdit, onCancel, action, onCheckCancel, highlightId }) {
  const [filter, setFilter] = useState('ALL')
  const [openId, setOpenId] = useState(null)
  if (user?.id == null) return null

  const items = history.data ?? []
  const counts = countByStatus(items)
  const visible = filter === 'ALL' ? items : items.filter(item => item.status === filter)
  const groups = groupRequests(visible, businessToday())
  const opened = items.find(item => item.id === openId) ?? null
  const closePanel = () => setOpenId(null)
  const rowProps = { action, onEdit, onCancel, onCheckCancel, onOpen: item => setOpenId(item.id) }

  return (
    <section className="lh-page" aria-label="My leave" aria-busy={history.isFetching}>
      <PageHeader
        title="My leave"
        description={!history.isPending && !history.isError
          ? `${items.length} ${items.length === 1 ? 'request' : 'requests'} across all years and statuses`
          : undefined}
        actions={!history.isPending && <>
          {history.isFetching && <span className="lh-updating" role="status">Updating…</span>}
          <Button size="sm" variant="secondary" isDisabled={history.isFetching} onPress={() => history.refetch()}>Refresh</Button>
        </>}
      />
      {history.isPending ? (
        <div className="lh-card"><SkeletonRows rows={4} /></div>
      ) : history.isError ? (
        <div className="lh-card lh-state">
          <div role="alert">
            <h2>Leave history unavailable</h2>
            <p>We could not load your requests. Please try again.</p>
          </div>
          <Button variant="secondary" onPress={() => history.refetch()}>Try again</Button>
        </div>
      ) : items.length === 0 ? (
        <div className="lh-card">
          <EmptyState icon={icons.tray} title="No requests yet" description="Your leave requests will appear here after you submit one." />
        </div>
      ) : (
        <>
          <StatusChips value={filter} counts={counts} onChange={setFilter} />
          {groups.length === 0 ? (
            <div className="lh-card">
              <EmptyState icon={icons.tray} title={`No ${STATUS_LABELS[filter]?.toLowerCase()} requests`} description="Choose another status to see more." />
            </div>
          ) : (
            <div className="lh-card">
              {groups.map(group => (
                <section className="lh-group" key={group.key} aria-labelledby={`lh-group-${group.key}`}>
                  <h2 className="lh-group__title" id={`lh-group-${group.key}`}>
                    {group.title}<span>{group.items.length}</span>
                  </h2>
                  <ul className="lh-list">
                    {group.items.map(item => (
                      <RequestRow key={item.id} item={item} isHighlighted={item.id === highlightId} {...rowProps} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
      <RequestDialog
        request={opened}
        onClose={closePanel}
        footer={opened && <OwnerFooter item={opened} action={action} onEdit={onEdit} onCancel={onCancel} onCheckCancel={onCheckCancel} onClose={closePanel} />}
      />
    </section>
  )
}
