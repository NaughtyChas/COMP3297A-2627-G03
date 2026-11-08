import { Button, Card, FieldError, Form, Input, Label, Radio, RadioGroup, TextArea, TextField } from '@heroui/react'
import { useEffect, useRef, useState } from 'react'

import { businessToday } from '../../lib/businessDate'
import { inclusiveLeaveDays, validateLeaveDraft } from './leaveDraft'
import './leave-form.css'

const emptyDraft = { type: 'ANNUAL', start_date: '', end_date: '', reason: '' }
const fieldNames = ['type', 'start_date', 'end_date', 'reason']

function cleanFieldErrors(fields = {}) {
  const result = {}
  for (const key of [...fieldNames, 'non_field_errors']) {
    const messages = typeof fields[key] === 'string' ? [fields[key]] : fields[key]
    if (Array.isArray(messages)) {
      const valid = messages.filter(message => typeof message === 'string' && message)
      if (valid.length) result[key] = valid
    }
  }
  return result
}

/** Reusable for #28: the caller owns the API write and optional status recheck. */
export default function LeaveApplicationForm({
  initialValues, onSubmit, onCancel, onCheckStatus,
  submitLabel = 'Submit request', pendingLabel = 'Submitting your request…',
  formDescription = 'Choose full calendar days. Your Approver will see the request after submission.',
  discardMessage = 'Discard this request?',
  notConfirmedMessage = 'No matching active request was found. You can submit again.',
}) {
  const [values, setValues] = useState(() => ({ ...emptyDraft, ...initialValues }))
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const [pending, setPending] = useState(false)
  const [checking, setChecking] = useState(false)
  const lock = useRef(false)
  const feedback = useRef(null)
  const days = inclusiveLeaveDays(values.start_date, values.end_date)
  const reasonRequired = days != null && days > 4
  const disabled = pending || checking || uncertain

  useEffect(() => { if (message) feedback.current?.focus() }, [message])

  function update(key, value) {
    setValues(current => ({ ...current, [key]: value }))
    setErrors(current => {
      const next = { ...current }
      delete next[key]
      delete next.non_field_errors
      return next
    })
    setMessage('')
  }

  async function submit(event) {
    event.preventDefault()
    if (lock.current || uncertain) return
    const nextErrors = validateLeaveDraft(values, businessToday())
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      setMessage('Check the highlighted fields before submitting.')
      return
    }
    lock.current = true
    setPending(true)
    setErrors({})
    setMessage('')
    try {
      await onSubmit({ ...values, reason: values.reason.trim() })
    } catch (error) {
      if (error.code === 'validation_error') {
        const fields = cleanFieldErrors(error.fields)
        setErrors(fields)
        setMessage(fields.non_field_errors?.join(' ') || 'Check the highlighted fields before submitting.')
      } else if (error.status === undefined || error.status >= 500) {
        // The write may have reached the server. Verify history before another attempt.
        setUncertain(true)
        setMessage('We could not confirm this request. Check its status before trying again.')
      } else {
        setMessage(error.message || 'The request could not be completed. Please try again.')
      }
    } finally {
      lock.current = false
      setPending(false)
    }
  }

  async function checkStatus() {
    if (!onCheckStatus || checking) return
    setChecking(true)
    try {
      const found = await onCheckStatus(values)
      if (!found) {
        setUncertain(false)
        setMessage(notConfirmedMessage)
      }
    } catch {
      setMessage('Status could not be checked. Please try again before submitting.')
    } finally {
      setChecking(false)
    }
  }

  return (
    <Card className="leave-form-card">
      <Card.Header>
        <h2 id="leave-form-title">Leave details</h2>
        <Card.Description>{formDescription}</Card.Description>
      </Card.Header>
      <Card.Content>
        <Form noValidate validationBehavior="native" validationErrors={errors} aria-labelledby="leave-form-title" aria-busy={pending || checking} onSubmit={submit} className="leave-form">
          {message && <p className="leave-form-feedback" role="alert" tabIndex={-1} ref={feedback}>{message}</p>}
          <RadioGroup value={values.type} onChange={value => update('type', value)} isDisabled={disabled} aria-label="Leave type" className="leave-form-types">
            <Label>Leave type</Label>
            <div className="leave-form-type-options">
              <Radio value="ANNUAL" className="leave-form-type">
                <Radio.Content>
                  <Radio.Control><Radio.Indicator /></Radio.Control>
                  <span><strong>Annual leave</strong><small>Request at least one day ahead</small></span>
                </Radio.Content>
              </Radio>
              <Radio value="SICK" className="leave-form-type">
                <Radio.Content>
                  <Radio.Control><Radio.Indicator /></Radio.Control>
                  <span><strong>Sick leave</strong><small>Future dates or recent illness</small></span>
                </Radio.Content>
              </Radio>
            </div>
            {errors.type && <p className="leave-form-error">{errors.type.join(' ')}</p>}
          </RadioGroup>

          <div className="leave-form-dates">
            <TextField name="start_date" type="date" isRequired isDisabled={disabled} value={values.start_date} onChange={value => update('start_date', value)}>
              <Label>Start date</Label>
              <Input />
              <FieldError>{({ validationErrors }) => validationErrors.join(' ')}</FieldError>
            </TextField>
            <TextField name="end_date" type="date" isRequired isDisabled={disabled} value={values.end_date} onChange={value => update('end_date', value)}>
              <Label>End date</Label>
              <Input />
              <FieldError>{({ validationErrors }) => validationErrors.join(' ')}</FieldError>
            </TextField>
          </div>

          <div className="leave-form-count" role="status" aria-live="polite">
            <strong>{days == null ? 'Choose both dates' : `${days} calendar ${days === 1 ? 'day' : 'days'}`}</strong>
            <span>Both the start and end dates count. One application must stay within a calendar year.</span>
          </div>

          <TextField name="reason" isRequired={reasonRequired} isDisabled={disabled} value={values.reason} onChange={value => update('reason', value)}>
            <Label>Reason {reasonRequired ? '(required)' : '(optional)'}</Label>
            <TextArea rows={4} placeholder="Add context for your Approver" />
            <FieldError>{({ validationErrors }) => validationErrors.join(' ')}</FieldError>
          </TextField>
          <p className="leave-form-reason-help">A reason is required for 5 or more days. {Array.from(values.reason).length}/1,000 characters</p>

          <div className="leave-form-actions">
            {uncertain ? (
              <Button type="button" isPending={checking} isDisabled={checking || !onCheckStatus} onPress={checkStatus}>Check request status</Button>
            ) : (
              <Button type="submit" isPending={pending} isDisabled={pending}>{pending ? pendingLabel : submitLabel}</Button>
            )}
            {onCancel && <Button type="button" variant="secondary" isDisabled={pending || checking} onPress={() => {
              const dirty = fieldNames.some(key => values[key] !== (initialValues?.[key] ?? emptyDraft[key]))
              if (dirty && !window.confirm(discardMessage)) return
              onCancel()
            }}>Back</Button>}
          </div>
          {pending && <p role="status">{pendingLabel}</p>}
        </Form>
      </Card.Content>
    </Card>
  )
}
