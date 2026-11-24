import { Button, buttonVariants } from '@heroui/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { queryKeys } from '../../api/query'
import { appPaths } from '../../app/routes'
import { Icon, PageHeader, STATUS_LABELS, SkeletonRows, StatusPill } from '../../components'
import LeaveApplicationForm from './LeaveApplicationForm'
import { fetchOwnLeave, updateOwnLeave } from './leaveActions'
import './requests.css'

function matchesDraft(record, values) {
  return record.type === values.type
    && record.start_date === values.start_date
    && record.end_date === values.end_date
    && record.reason === values.reason.trim()
}

const SUCCESSFUL_EDIT_STATUSES = new Set(['PENDING', 'AUTO_APPROVED'])

function StateCard({ title, message, onRetry }) {
  return (
    <div className="rq-card rq-state">
      <h2>{title}</h2>
      <p role="alert">{message}</p>
      <div className="rq-state__actions">
        {onRetry && <Button variant="secondary" onPress={onRetry}>Try again</Button>}
        <Link className={buttonVariants({ variant: 'secondary' })} to={appPaths.requests}>Back to my leave</Link>
      </div>
    </div>
  )
}

/** A missing request stays missing, so only other failures are worth another try. */
function LoadFailure({ error, onRetry }) {
  if (error.status === 404 || error.code === 'not_found') {
    return <StateCard title="Request not found" message="This request does not exist or is not yours." />
  }
  return <StateCard title="Request unavailable" message="We could not load this request. Please try again." onRetry={onRetry} />
}

export default function EditRequestPage({ user }) {
  const { id: rawId } = useParams()
  const id = /^[1-9]\d*$/.test(rawId || '') ? Number(rawId) : NaN
  const validId = Number.isSafeInteger(id)
  const client = useQueryClient()
  const navigate = useNavigate()
  const baseline = useRef(null)
  const [saved, setSaved] = useState(null)
  const [conflict, setConflict] = useState('')
  const detail = useQuery({
    queryKey: queryKeys.leaveDetail(user.id, id),
    queryFn: ({ signal }) => fetchOwnLeave(id, user.id, { signal }),
    enabled: validId,
  })
  const update = useMutation({ mutationFn: values => updateOwnLeave(id, user.id, values) })

  function showSaved(record) {
    setSaved(record)
    void client.invalidateQueries({ queryKey: ['users', user.id] })
  }

  async function submit(values) {
    baseline.current = detail.data.updated_at
    try {
      showSaved(await update.mutateAsync(values))
    } catch (error) {
      if (error.code === 'state_conflict') {
        setConflict(error.message)
        await detail.refetch()
      }
      throw error
    }
  }

  async function checkStatus(values) {
    const current = await fetchOwnLeave(id, user.id)
    client.setQueryData(queryKeys.leaveDetail(user.id, id), current)
    if (current.updated_at !== baseline.current
      && SUCCESSFUL_EDIT_STATUSES.has(current.status)
      && matchesDraft(current, values)) {
      showSaved(current)
      return current
    }
    if (!current.can_edit) {
      setConflict('This request changed while you were editing it.')
      void client.invalidateQueries({ queryKey: ['users', user.id] })
      return current
    }
    if (current.updated_at !== baseline.current) {
      setConflict('This request changed while your edit was being checked. Open it from your history to see the latest values.')
      void client.invalidateQueries({ queryKey: ['users', user.id] })
      return current
    }
    return null
  }

  return (
    <section className="rq-page" aria-label="Edit leave request">
      <PageHeader
        title="Edit request"
        description={validId && !saved && !conflict && detail.data?.can_edit ? `Request #${id}. A revised request that qualifies is auto-approved; otherwise it waits for your Approver.` : undefined}
      />
      {!validId ? <StateCard title="Request not found" message="Choose a request from your leave history." />
        : saved ? (
          <div className="rq-card rq-done">
            <span className="rq-done__mark" aria-hidden="true"><Icon name="check" size={22} /></span>
            <h2>Changes saved</h2>
            <p>Your request #{saved.id} was updated and {saved.status === 'PENDING' ? 'remains' : 'is now'} {STATUS_LABELS[saved.status]}.</p>
            <StatusPill status={saved.status} />
            <div className="rq-done__actions">
              <Link className={buttonVariants({ variant: 'primary' })} to={appPaths.requests} state={{ highlight: saved.id }}>View in My leave</Link>
            </div>
          </div>
        )
          : detail.isPending ? <div className="rq-card"><SkeletonRows rows={4} /></div>
            : detail.isError ? <LoadFailure error={detail.error} onRetry={() => detail.refetch()} />
              : !detail.data.can_edit ? <StateCard title="This request cannot be edited" message={conflict || `Its current status is ${STATUS_LABELS[detail.data.status]}. Only Pending requests can be edited.`} />
                : conflict ? <StateCard title="Request changed" message={conflict} />
                  : <LeaveApplicationForm
                    key={detail.data.id}
                    user={user}
                    excludeId={detail.data.id}
                    initialValues={{ type: detail.data.type, start_date: detail.data.start_date, end_date: detail.data.end_date, reason: detail.data.reason }}
                    submitLabel="Save changes"
                    pendingLabel="Saving your changes…"
                    discardMessage="Discard your changes?"
                    notConfirmedMessage="The changes were not saved. You can try again."
                    onSubmit={submit}
                    onCheckStatus={checkStatus}
                    onCancel={() => navigate(appPaths.requests)}
                  />}
    </section>
  )
}
