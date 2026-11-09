import { useEffect, useRef, useState } from 'react'
import { Button } from '@heroui/react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router'

import { queryKeys } from '../../api/query'
import { EmptyState, Icon, PageHeader, RequestDialog, SkeletonRows, TypeChip, UserAvatar, icons, useConfirm } from '../../components'
import { businessToday } from '../../lib/businessDate'
import { formatDays, formatPeriod, startUrgency } from '../../lib/leaveFormat'
import DecisionForm from './DecisionForm'
import { DecisionInputError, submitDecision } from './submitDecision'
import './approvals.css'

const NO_LONGER_PENDING = 'That request is no longer pending. The queue was refreshed.'

function pendingLabel(count) {
  if (count === 0) return 'Nothing is waiting for a decision.'
  return `${count} pending ${count === 1 ? 'request' : 'requests'}, earliest start first.`
}

function commentMissing(application, comment) {
  return application.days > 4 && !comment.trim()
}

function RequestRow({ application, isOwn, today, isBusy, onOpen, onDecide }) {
  const person = application.applicant_summary
  const urgency = startUrgency(application.start_date, today)
  return (
    <section className="ap-row" aria-label={`Request #${application.id}`}>
      <button type="button" className="ap-row__open" onClick={onOpen}>
        <UserAvatar id={application.applicant} name={person.name} size={32} />
        <span className="ap-row__text">
          <span className="ap-row__who">
            <strong>{person.name}</strong>
            {isOwn && <span className="lf-you">You</span>}
            <span className="ap-row__dept">{person.department} · {person.staff_id}</span>
          </span>
          <span className="ap-row__facts">
            <TypeChip type={application.type} />
            <span className="ap-row__period">{formatPeriod(application)}</span>
            <span>{formatDays(application.days)}</span>
            <span className="ap-row__urgency" data-soon={urgency.soon}>{urgency.text}</span>
            {application.days > 4 && (
              <span className="ap-row__needed"><Icon name="comment" size={14} />Comment needed</span>
            )}
          </span>
          {application.reason && <span className="ap-row__reason">{application.reason}</span>}
        </span>
        <Icon name="chevronRight" size={16} className="ap-row__chevron" />
      </button>
      <div className="ap-row__actions">
        <Button size="sm" variant="secondary" isDisabled={isBusy} onPress={() => onDecide('REJECTED')}>Reject</Button>
        <Button size="sm" isDisabled={isBusy} onPress={() => onDecide('APPROVED')}>Approve</Button>
      </div>
    </section>
  )
}

function DecidedFooter({ decision, next, remaining, onNext, onClose }) {
  return (
    <div className="ap-decided">
      <p className="ap-decided__line" data-decision={decision}>
        <Icon name={decision === 'APPROVED' ? 'checkFill' : 'badFill'} size={16} />
        {decision === 'APPROVED' ? 'Approved.' : 'Rejected.'}
        <span>{remaining === 0 ? 'Nothing left to review.' : `${remaining} left · next: ${next.applicant_summary.name}`}</span>
      </p>
      <div className="ap-decision__actions">
        <Button variant="secondary" onPress={onClose}>Close</Button>
        {next && <Button onPress={onNext}>Review next</Button>}
      </div>
    </div>
  )
}

export default function PendingQueue({ viewerId, loadQueue, request }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [notice, setNotice] = useState('')
  const [openId, setOpenId] = useState(location.state?.openRequest ?? null)
  const [drafts, setDrafts] = useState({})
  const [failures, setFailures] = useState({})
  const [savingId, setSavingId] = useState(null)
  const [decided, setDecided] = useState(null)
  const busy = useRef(false)
  const [confirm, confirmDialog] = useConfirm()
  const client = useQueryClient()
  const queue = useQuery({
    queryKey: queryKeys.approvals(viewerId),
    queryFn: ({ signal }) => loadQueue(signal),
  })
  const today = businessToday()
  const items = queue.data ?? []

  // A row on the Overview opens its request here once; a reload should not reopen it.
  useEffect(() => {
    if (location.state?.openRequest != null) navigate(location.pathname, { replace: true, state: null })
  }, [location.pathname, location.state, navigate])

  // The sidebar count comes from the dashboard, so it reloads when the queue shows another number.
  useEffect(() => {
    if (!queue.data) return
    const counted = client.getQueryData(queryKeys.dashboard(viewerId))?.pending_application_count
    if (counted !== undefined && counted !== queue.data.length) {
      void client.invalidateQueries({ queryKey: queryKeys.dashboard(viewerId) })
    }
  }, [client, queue.data, viewerId])

  const opened = queue.isError ? null : items.find(item => item.id === openId) ?? null
  // The open request left the queue, for example because its owner cancelled it.
  if (openId != null && !decided && queue.data && !opened && !queue.isError) {
    setOpenId(null)
    setNotice(NO_LONGER_PENDING)
  }

  function open(id) {
    setDecided(null)
    setOpenId(id)
  }

  function close() {
    setDecided(null)
    setOpenId(null)
  }

  function setFailure(id, failure) {
    setFailures(current => ({ ...current, [id]: failure }))
  }

  function setDraft(id, comment) {
    setDrafts(current => ({ ...current, [id]: comment }))
    setFailure(id, null)
  }

  /** True when the failure is dealt with by a refreshed queue and needs nothing on the request. */
  async function afterFailure(error, id) {
    if (['state_conflict', 'not_found'].includes(error.code)) {
      close()
      setNotice(NO_LONGER_PENDING)
      await queue.refetch()
      return true
    }
    if (error.code === 'application_changed') {
      const result = await queue.refetch()
      // Still waiting: the dialog now shows the latest details and explains the refusal.
      if (result.data?.some(item => item.id === id)) return false
      close()
      setNotice(NO_LONGER_PENDING)
      return true
    }
    if (error.status === undefined || error.status >= 500) {
      close()
      setNotice('The decision could not be confirmed. Checking the queue…')
      const result = await queue.refetch()
      setNotice(result.isError
        ? 'The decision could not be confirmed. Reload the queue before deciding again.'
        : 'The decision could not be confirmed. The queue was refreshed.')
      return true
    }
    return false
  }

  async function decide(application, decision, { fromPanel = false } = {}) {
    if (busy.current) return
    const { id } = application
    const comment = drafts[id] ?? ''
    // Long leave needs a comment first, so it never reaches the reject confirmation without one.
    if (commentMissing(application, comment)) {
      open(id)
      if (fromPanel) setFailure(id, new DecisionInputError('Enter a comment for leave longer than 4 days.'))
      return
    }
    if (decision === 'REJECTED') {
      const agreed = await confirm({
        title: `Reject ${application.applicant_summary.name}'s request?`,
        body: `${formatPeriod(application)}. ${comment.trim() ? 'Your comment will be sent.' : 'No comment will be sent.'}`,
        confirmLabel: 'Reject request',
        cancelLabel: 'Keep pending',
        danger: true,
      })
      if (!agreed || busy.current) return
    }
    busy.current = true
    setSavingId(id)
    setFailure(id, null)
    try {
      const saved = await submitDecision(application, decision, comment, request)
      setNotice(`Request #${id} ${decision === 'APPROVED' ? 'approved' : 'rejected'}.`)
      setDrafts(current => {
        const next = { ...current }
        delete next[id]
        return next
      })
      if (fromPanel) setDecided({ item: { ...application, ...saved, status: decision }, decision })
      await client.invalidateQueries({ queryKey: ['users', viewerId] })
    } catch (problem) {
      if (!await afterFailure(problem, id)) {
        setFailure(id, problem)
        open(id)
      }
    } finally {
      busy.current = false
      setSavingId(null)
    }
  }

  const remaining = decided ? items.filter(item => item.id !== decided.item.id) : []

  return (
    <section className="ap-page" aria-label="Pending queue">
      <PageHeader
        title="Approvals"
        description={queue.data ? pendingLabel(items.length) : 'Review requests and record your decision.'}
        actions={queue.isPending || queue.isError ? null : <>
          {queue.isFetching && <span className="ap-refreshing" role="status">Refreshing queue…</span>}
          <Button size="sm" variant="secondary" isDisabled={queue.isFetching} onPress={() => queue.refetch()}>Refresh</Button>
        </>}
      />
      {notice && <p className="ap-notice" role="status">{notice}</p>}
      {queue.isError ? (
        <div className="ap-card ap-state">
          <p role="alert">Could not load the pending queue.</p>
          <Button variant="secondary" onPress={() => queue.refetch()}>Retry</Button>
        </div>
      ) : queue.isPending ? (
        <div className="ap-card"><SkeletonRows rows={3} /></div>
      ) : items.length === 0 ? (
        <div className="ap-card">
          <EmptyState icon={icons.approvals} tone="ok" title="No pending requests." description="New requests will appear here." />
        </div>
      ) : (
        <div className="ap-card ap-list">
          {items.map(application => (
            <RequestRow
              key={application.id}
              application={application}
              isOwn={application.applicant === viewerId}
              today={today}
              isBusy={savingId !== null}
              onOpen={() => open(application.id)}
              onDecide={decision => decide(application, decision)}
            />
          ))}
        </div>
      )}
      <RequestDialog
        request={decided?.item ?? opened}
        isOwn={(decided?.item ?? opened)?.applicant === viewerId}
        onClose={close}
        footer={decided ? (
          <DecidedFooter
            decision={decided.decision}
            next={remaining[0]}
            remaining={remaining.length}
            onNext={() => open(remaining[0].id)}
            onClose={close}
          />
        ) : opened && (
          <DecisionForm
            key={opened.id}
            application={opened}
            comment={drafts[opened.id] ?? ''}
            failure={failures[opened.id]}
            saving={savingId === opened.id}
            onCommentChange={value => setDraft(opened.id, value)}
            onDecide={decision => decide(opened, decision, { fromPanel: true })}
          />
        )}
      />
      {confirmDialog}
    </section>
  )
}
