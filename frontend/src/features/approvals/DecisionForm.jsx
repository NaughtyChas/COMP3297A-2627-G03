import { useRef, useState } from 'react'
import { submitDecision } from './submitDecision'

export default function DecisionForm({ application, request, onSaved, onFailure }) {
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)

  async function decide(decision) {
    if (busy.current) return
    busy.current = true
    setSaving(true)
    setError('')
    try {
      await submitDecision(application, decision, comment, request)
      await onSaved(decision)
    } catch (failure) {
      if (!await onFailure?.(failure)) setError(failure.message)
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return <fieldset disabled={saving}>
    <legend>Review decision</legend>
    <label>Comment
      <textarea maxLength={1000} value={comment} onChange={event => { setComment(event.target.value); setError('') }} />
    </label>
    <button type="button" onClick={() => decide('APPROVED')}>Approve</button>
    <button type="button" onClick={() => decide('REJECTED')}>Reject</button>
    {saving && <p role="status">Saving…</p>}
    {error && <p role="alert">{error}</p>}
  </fieldset>
}
