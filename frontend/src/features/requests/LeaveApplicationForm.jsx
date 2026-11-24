import { Button, FieldError, Form, Label, TextArea, TextField } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'

import { queryKeys } from '../../api/query'
import { Icon, useConfirm } from '../../components'
import { businessToday, shiftDate } from '../../lib/businessDate'
import { formatPeriod, leaveLabel, LEAVE_TYPES, LEAVE_SHORT_LABELS } from '../../lib/leaveFormat'
import LeaveCalendar from './LeaveCalendar'
import { fetchLeaveHistory } from './historyQuery'
import { availableDays, evaluateDraft, leaveMarks } from './leaveChecks'
import { validateLeaveDraft } from './leaveDraft'
import './requests.css'

const emptyDraft = { type: 'ANNUAL', start_date: '', end_date: '', reason: '' }
const fieldNames = ['type', 'start_date', 'end_date', 'reason']
const checkIcons = { ok: 'checkFill', bad: 'badFill' }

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

function TypePicker({ value, available, isDisabled, onChange }) {
  return (
    <fieldset className="rq-types" data-type={value} disabled={isDisabled}>
      <legend className="sr-only">Leave type</legend>
      <span className="rq-types__thumb" aria-hidden="true" />
      {LEAVE_TYPES.map(type => (
        <label className="rq-type" key={type}>
          <input
            className="sr-only"
            type="radio"
            name="type"
            value={type}
            checked={value === type}
            onChange={() => onChange(type)}
          />
          <strong>{LEAVE_SHORT_LABELS[type]}</strong>
          {available[type] != null && (
            <small>{Math.max(available[type], 0)} {available[type] === 1 ? 'day' : 'days'} available</small>
          )}
        </label>
      ))}
    </fieldset>
  )
}

function BalanceStrip({ type, year, available, after }) {
  if (available == null) return null
  return (
    <p className="rq-balance">
      <span>{type === 'ANNUAL' ? 'Annual' : 'Sick'} balance {year}</span>
      <span className="rq-balance__figures">
        {after == null ? `${available} left` : <>
          {available}
          <Icon name="arrowRight" size={14} label="becomes" />
          <strong data-short={after < 0}>{after} left</strong>
        </>}
      </span>
    </p>
  )
}

function Checks({ checks }) {
  return (
    <ul className="rq-checks" aria-label="Request checks">
      {checks.map(check => (
        <li key={check.key} data-state={check.state}>
          <span className="rq-checks__icon">
            {checkIcons[check.state] ? <Icon name={checkIcons[check.state]} size={16} /> : <span className="rq-checks__idle" />}
          </span>
          <span>
            {check.label}
            {check.detail && <small>{check.detail}</small>}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Shared by New and Edit: the caller owns the API write and the optional status recheck. */
export default function LeaveApplicationForm({
  user, excludeId, initialValues, onSubmit, onCancel, onCheckStatus,
  submitLabel = 'Submit request', pendingLabel = 'Submitting your request…',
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
  const [confirm, confirmDialog] = useConfirm()
  const today = businessToday()
  const disabled = pending || checking || uncertain

  const history = useQuery({
    queryKey: queryKeys.leaveHistory(user?.id),
    queryFn: fetchLeaveHistory,
    enabled: user?.id != null,
  })
  const quotas = { annual: user?.annual_leave_quota, sick: user?.sick_leave_quota }
  const summary = evaluateDraft({ values, today, history: history.data, quotas, excludeId })
  const marks = useMemo(() => leaveMarks(history.data, excludeId), [history.data, excludeId])
  const year = Number((values.start_date || today).slice(0, 4))
  const available = {
    ANNUAL: availableDays({ type: 'ANNUAL', year, quota: quotas.annual, history: history.data, excludeId }),
    SICK: availableDays({ type: 'SICK', year, quota: quotas.sick, history: history.data, excludeId }),
  }
  const hasDates = summary.days != null
  const dateErrors = [...(errors.type ?? []), ...(errors.start_date ?? []), ...(errors.end_date ?? [])]

  useEffect(() => { if (message) feedback.current?.focus() }, [message])

  function clearFor(keys) {
    setErrors(current => {
      const next = { ...current }
      for (const key of keys) delete next[key]
      delete next.non_field_errors
      return next
    })
    setMessage('')
  }

  function update(key, value) {
    setValues(current => ({ ...current, [key]: value }))
    clearFor(key === 'type' ? fieldNames : [key])
  }

  function chooseDates(start, end) {
    setValues(current => ({ ...current, start_date: start, end_date: end }))
    clearFor(['start_date', 'end_date'])
  }

  async function submit(event) {
    event.preventDefault()
    if (lock.current || uncertain) return
    const nextErrors = validateLeaveDraft(values, today)
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      setMessage('Check the dates and reason before submitting.')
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
        setMessage(fields.non_field_errors?.join(' ') || 'Check the dates and reason before submitting.')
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

  async function leave() {
    const dirty = fieldNames.some(key => values[key] !== (initialValues?.[key] ?? emptyDraft[key]))
    if (dirty && !await confirm({ title: discardMessage, confirmLabel: 'Discard', cancelLabel: 'Keep editing', danger: true })) return
    onCancel()
  }

  return (
    <Form
      className="rq"
      noValidate
      validationBehavior="native"
      validationErrors={errors.reason ? { reason: errors.reason } : undefined}
      aria-labelledby="leave-form-title"
      aria-busy={pending || checking}
      onSubmit={submit}
    >
      {message && <p className="rq-feedback" role="alert" tabIndex={-1} ref={feedback}>{message}</p>}
      <div className="rq-layout">
        <section className="rq-card rq-picker" aria-label="Choose dates">
          <TypePicker value={values.type} available={available} isDisabled={disabled} onChange={type => update('type', type)} />
          <LeaveCalendar
            start={values.start_date}
            end={values.end_date}
            today={today}
            earliest={values.type === 'ANNUAL' ? shiftDate(today, 1) : undefined}
            marks={marks}
            isDisabled={disabled}
            onChange={chooseDates}
          />
          {dateErrors.length > 0 && <p className="rq-date-error">{dateErrors.join(' ')}</p>}
          <div className="rq-legend">
            <span data-key="pending">Your pending</span>
            <span data-key="approved">Your approved</span>
            <span data-key="auto">Your auto-approved</span>
            <span data-key="today">Today</span>
            <span data-key="overlap">Overlap</span>
          </div>
          <p className="rq-hint">Click the first day, then the last. For one day, click it twice. Both ends count.</p>
        </section>

        <aside className="rq-card rq-summary">
          <div className="rq-summary__head">
            <div>
              <h2 id="leave-form-title">{leaveLabel(values.type)}</h2>
              <p>{hasDates ? formatPeriod(values) : 'Choose your dates'}</p>
            </div>
            <p className="rq-summary__days" role="status">
              {hasDates ? <>
                <strong className="lf-roll" key={summary.days}>{summary.days}</strong> {summary.days === 1 ? 'day' : 'days'}
              </> : <span className="sr-only">No dates chosen</span>}
            </p>
          </div>
          <BalanceStrip type={values.type} year={year} available={summary.available} after={summary.after} />

          <TextField name="reason" isRequired={summary.reasonRequired} isDisabled={disabled} value={values.reason} onChange={value => update('reason', value)} className="rq-reason">
            <div className="rq-reason__label">
              <Label>Reason</Label>
              <span data-required={summary.reasonRequired}>{summary.reasonRequired ? (values.type === 'SPECIAL' ? 'Required' : 'Required over 4 days') : 'Optional'}</span>
            </div>
            <TextArea rows={3} placeholder="Add context for your Approver" />
            <FieldError>{({ validationErrors }) => validationErrors.join(' ')}</FieldError>
            <small className="rq-reason__count">{Array.from(values.reason).length}/1,000</small>
          </TextField>

          <Checks checks={summary.checks} />

          <div className="rq-actions">
            {uncertain ? (
              <Button type="button" fullWidth isPending={checking} isDisabled={checking || !onCheckStatus} onPress={checkStatus}>Check request status</Button>
            ) : (
              <Button type="submit" fullWidth isPending={pending} isDisabled={pending}>{pending ? pendingLabel : submitLabel}</Button>
            )}
            {onCancel && <Button type="button" variant="ghost" fullWidth isDisabled={pending || checking} onPress={leave}>Back</Button>}
          </div>
          {pending && <p className="sr-only" role="status">{pendingLabel}</p>}
        </aside>
      </div>
      {confirmDialog}
    </Form>
  )
}
