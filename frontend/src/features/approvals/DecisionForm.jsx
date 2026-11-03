import { useId, useRef, useState } from 'react'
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
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const commentId = useId()
  const errorId = `${commentId}-error`

  async function decide(decision) {
    if (busy.current) return
    busy.current = true
    setSaving(true)
    setError('')
    try {
      await submitDecision(application, decision, comment, request)
      await onSaved(decision)
    } catch (failure) {
      if (!await onFailure?.(failure)) setError(decisionErrorMessage(failure))
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return <fieldset disabled={saving}>
    <legend>Review decision</legend>
    <label htmlFor={commentId}>Comment</label>
    <textarea id={commentId} maxLength={1000} value={comment}
      aria-describedby={error ? errorId : undefined}
      onChange={event => { setComment(event.target.value); setError('') }} />
    <button type="button" onClick={() => decide('APPROVED')}>Approve</button>
    <button type="button" onClick={() => decide('REJECTED')}>Reject</button>
    {saving && <p role="status">Saving…</p>}
    {error && <p id={errorId} role="alert">{error}</p>}
  </fieldset>
}
