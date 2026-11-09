import { useId } from 'react'
import { Button, Label, TextArea, TextField } from '@heroui/react'

import { Icon } from '../../components'

export function decisionErrorMessage(failure) {
  const field = failure?.code === 'validation_error' ? failure.fields?.comment : undefined
  const messages = Array.isArray(field) ? field : [field]
  return messages.find(message => typeof message === 'string' && message.trim())
    || failure?.message
    || 'The decision could not be saved.'
}

/**
 * The panel footer on a pending request. The queue owns the comment draft, so it survives a
 * closed panel and a queue refresh, and the queue owns the write.
 */
export default function DecisionForm({ application, comment, failure, saving, onCommentChange, onDecide }) {
  const commentId = useId()
  const errorId = `${commentId}-error`
  const hintId = `${commentId}-hint`
  const commentNeeded = application.days > 4
  const error = failure ? decisionErrorMessage(failure) : ''

  return (
    <fieldset className="ap-decision" disabled={saving}>
      <legend className="sr-only">Review decision</legend>
      {commentNeeded && !error && (
        <p className="ap-decision__needed" id={hintId}>
          <Icon name="warnFill" size={16} />
          A comment is required for leave longer than 4 days.
        </p>
      )}
      <TextField
        className="ap-decision__comment"
        isDisabled={saving}
        isInvalid={failure?.code === 'validation_error'}
        value={comment}
        onChange={onCommentChange}
        aria-describedby={error ? errorId : commentNeeded ? hintId : undefined}
      >
        <Label>Comment</Label>
        <TextArea rows={2} maxLength={1000} placeholder={commentNeeded ? 'Required for this length' : 'Optional'} />
      </TextField>
      {error && <p id={errorId} className="ap-decision__error" role="alert">{error}</p>}
      {saving && <p className="sr-only" role="status">Saving…</p>}
      <div className="ap-decision__actions">
        <Button variant="secondary" isDisabled={saving} onPress={() => onDecide('REJECTED')}>Reject</Button>
        <Button isDisabled={saving} onPress={() => onDecide('APPROVED')}>
          <Icon name="check" size={16} />
          Approve
        </Button>
      </div>
    </fieldset>
  )
}
