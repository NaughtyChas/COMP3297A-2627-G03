import { Button, Card } from '@heroui/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { queryKeys } from '../../api/query'
import { appPaths } from '../../app/routes'
import { PageHeader, SkeletonRows, StatusPill } from '../../components'
import LeaveApplicationForm from './LeaveApplicationForm'
import { fetchOwnLeave, updateOwnLeave } from './leaveActions'
import './edit-request.css'

function matchesDraft(record, values) {
  return record.type === values.type
    && record.start_date === values.start_date
    && record.end_date === values.end_date
    && record.reason === values.reason.trim()
}

function StateCard({ title, message, onRetry }) {
  return <Card className="leave-edit-state"><Card.Content>
    <h2>{title}</h2>
    <p role="alert">{message}</p>
    {onRetry && <Button variant="secondary" onPress={onRetry}>Try again</Button>}
    <Link to={appPaths.requests}>Back to my leave</Link>
  </Card.Content></Card>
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
    if (!current.can_edit) {
      setConflict('This request changed while you were editing it.')
      void client.invalidateQueries({ queryKey: ['users', user.id] })
      return current
    }
    if (current.updated_at !== baseline.current && matchesDraft(current, values)) {
      showSaved(current)
      return current
    }
    if (current.updated_at !== baseline.current) {
      setConflict('This request changed while your edit was being checked. Open it from your history to see the latest values.')
      void client.invalidateQueries({ queryKey: ['users', user.id] })
      return current
    }
    return null
  }

  return <section className="leave-edit-page" aria-label="Edit leave request">
    <PageHeader title="Edit request" description="Update a Pending leave request. The same date and balance rules apply." />
    {!validId ? <StateCard title="Request not found" message="Choose a request from your leave history." />
      : saved ? <Card className="leave-edit-state"><Card.Content>
        <StatusPill status={saved.status} />
        <h2>Changes saved</h2>
        <p>Your request #{saved.id} was updated and remains Pending.</p>
        <Link to={appPaths.requests}>View my leave history</Link>
      </Card.Content></Card>
        : detail.isPending ? <Card className="leave-edit-state"><Card.Content><SkeletonRows rows={4} /></Card.Content></Card>
          : detail.isError ? <StateCard title="Request unavailable" message={detail.error.message} onRetry={() => detail.refetch()} />
            : !detail.data.can_edit ? <StateCard title="This request cannot be edited" message={conflict || `Its current status is ${detail.data.status}. Only Pending requests can be edited.`} />
              : conflict ? <StateCard title="Request changed" message={conflict} />
              : <LeaveApplicationForm
                key={detail.data.id}
                initialValues={{ type: detail.data.type, start_date: detail.data.start_date, end_date: detail.data.end_date, reason: detail.data.reason }}
                submitLabel="Save changes"
                pendingLabel="Saving your changes…"
                formDescription="Update full calendar days. Your Approver will see the revised Pending request."
                discardMessage="Discard your changes?"
                notConfirmedMessage="The changes were not saved. You can try again."
                onSubmit={submit}
                onCheckStatus={checkStatus}
                onCancel={() => navigate(appPaths.requests)}
              />}
  </section>
}
