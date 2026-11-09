import { useId, useRef, useState } from 'react'
import { Button, Label, TextArea, TextField } from '@heroui/react'
import { submitDecision } from './submitDecision'

export function decisionErrorMessage(failure) {
  const field = failure?.code === 'validation_error' ? failure.fields?.comment : undefined
  const messages = Array.isArray(field) ? field : [field]
  return messages.find(message => typeof message === 'string' && message.trim())
    || failure?.message
    || 'The decision could not be saved.'
}

export default function DecisionForm({ application, request, onSaved, onFailure }) {
  const [comment, setComment] = useState('')
  const [failure, setFailure] = useState(null)
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const commentId = useId()
  const errorId = `${commentId}-error`
  const hintId = `${commentId}-hint`
  const commentNeeded = application.days > 4
  const error = failure ? decisionErrorMessage(failure) : ''

  async function decide(decision) {
    if (busy.current) return
    busy.current = true
    setSaving(true)
    setFailure(null)
    try {
      await submitDecision(application, decision, comment, request)
      await onSaved(decision)
    } catch (problem) {
      if (!await onFailure?.(problem)) setFailure(problem)
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return <fieldset className="approvals-decision" disabled={saving}>
    <legend className="sr-only">Review decision</legend>
    <TextField
      className="approvals-comment"
      isDisabled={saving}
      isInvalid={failure?.code === 'validation_error'}
      value={comment}
      onChange={value => { setComment(value); setFailure(null) }}
      aria-describedby={error ? errorId : commentNeeded ? hintId : undefined}
    >
      <Label>Comment</Label>
      <TextArea rows={2} maxLength={1000} />
    </TextField>
    <div className="approvals-decision-footer">
      <div className="approvals-decision-message">
        {error ? <p id={errorId} className="approvals-error" role="alert">{error}</p>
          : commentNeeded ? <p id={hintId}>A comment is required for leave longer than 4 days.</p> : null}
        {saving && <p role="status">Saving…</p>}
      </div>
      <div className="approvals-decision-actions">
        <Button size="sm" variant="secondary" isDisabled={saving} onPress={() => decide('REJECTED')}>Reject</Button>
        <Button size="sm" isDisabled={saving} onPress={() => decide('APPROVED')}>Approve</Button>
      </div>
    </div>
  </fieldset>
}
