import { useState } from 'react'
import { Button, FieldError, Input, Label, TextField } from '@heroui/react'

import { EmptyState, Icon, PageHeader, RequestDialog, SkeletonRows, StatusPill, TypeChip, UserAvatar, icons } from '../../components'
import { parseDate, shiftDate } from '../../lib/businessDate'
import { formatDate, formatDays, formatLongDate, formatPeriod, isActiveLeaveStatus, isApprovedAbsence, parseDateParts } from '../../lib/leaveFormat'
import './records.css'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
// Native date inputs report each typed year digit, so "0202" passes on the way to "2026".
const EARLIEST_YEAR = 1900

/** Distinct people with approved leave on this date, and others who are only waiting for a decision. */
export function absenceCounts(items) {
  const people = predicate => new Set((items ?? []).filter(predicate).map(item => item.applicant))
  const away = people(item => isApprovedAbsence(item.status))
  const pending = people(item => item.status === 'PENDING')
  return { away: away.size, pending: [...pending].filter(person => !away.has(person)).length }
}

function dayStatus(query) {
  if (query.isError) return { text: 'Unavailable', active: false }
  if (query.isPending) return { text: '…', active: false }
  const { away, pending } = absenceCounts(query.data?.items)
  return { text: away ? `${away} away` : pending ? `${pending} pending` : 'No leave', active: away + pending > 0 }
}

/**
 * Typing a year passes through values like 0002-11-09. Those stay in the box and are not
 * looked up, so a person can finish typing; leaving the box restores the date on screen.
 */
function DateField({ date, error, onChange }) {
  const [draft, setDraft] = useState(date)
  const [shown, setShown] = useState(date)
  if (date !== shown) {
    setShown(date)
    setDraft(date)
  }

  function type(value) {
    setDraft(value)
    if (parseDate(value) && Number(value.slice(0, 4)) >= EARLIEST_YEAR) onChange(value)
  }

  return (
    <TextField
      className="rec-picker__date"
      name="date"
      type="date"
      aria-label="Date"
      isInvalid={Boolean(error)}
      value={draft}
      onChange={type}
      onBlur={() => setDraft(date)}
    >
      <Label className="sr-only">Date</Label>
      <Input max="9999-12-31" />
      {error && <FieldError>{error}</FieldError>}
    </TextField>
  )
}

function WeekStrip({ week, date, today, onSelect }) {
  return (
    <div className="rec-week" role="group" aria-label="Choose a day this week">
      {week.map(({ date: day, query }, index) => {
        const status = dayStatus(query)
        const isToday = day === today
        return (
          <button
            type="button"
            className="rec-day"
            key={day}
            aria-pressed={day === date}
            aria-label={`${formatLongDate(day)}${isToday ? ', today' : ''}, ${status.text}`}
            data-away={status.active}
            data-today={isToday}
            onClick={() => onSelect(day)}
          >
            <span className="rec-day__name">{WEEKDAYS[index]}{isToday && <span className="rec-day__today"> · Today</span>}</span>
            <span className="rec-day__number">{parseDateParts(day)?.day}</span>
            <span className="rec-day__count">{status.text}</span>
          </button>
        )
      })}
    </div>
  )
}

function RecordRow({ item, onOpen }) {
  const person = item.applicant_summary
  return (
    <li className="rec-row" data-active={isActiveLeaveStatus(item.status)}>
      <button type="button" className="rec-row__person" onClick={() => onOpen(item)}>
        <UserAvatar id={person.id} name={person.name} size={32} />
        <span>
          <strong>{person.name}</strong>
          <small>{person.staff_id}</small>
        </span>
      </button>
      <span className="rec-row__dept">{person.department}</span>
      <span className="rec-row__leave">
        <span className="rec-row__type"><TypeChip type={item.type} />{formatDays(item.days)}</span>
        <small>{formatPeriod(item)}</small>
      </span>
      <span className="rec-row__status"><StatusPill status={item.status} /></span>
      <span className="rec-row__notes">
        {item.reason}
        {item.approval_comment && <small>Approver: {item.approval_comment}</small>}
      </span>
    </li>
  )
}

function CancellationFooter({ item, action, onCancel, onCheckCancel }) {
  const active = action?.id === item.id ? action : null
  const busy = active?.phase === 'pending' || active?.phase === 'checking'
  const needsCheck = active?.phase === 'uncertain' || active?.phase === 'checking'
  return (
    <div className="rec-cancel">
      {active?.message && (
        <p data-phase={active.phase} role={active.phase === 'success' ? 'status' : 'alert'}>{active.message}</p>
      )}
      {(item.can_cancel || needsCheck) && (
        <div className="rec-cancel__actions">
          {needsCheck ? (
            <Button variant="secondary" isPending={active.phase === 'checking'} isDisabled={busy} onPress={() => onCheckCancel?.(item)}>
              Check record status
            </Button>
          ) : (
            <Button variant="secondary" isPending={active?.phase === 'pending'} isDisabled={busy} onPress={() => onCancel?.(item)}>
              Cancel leave
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

export default function StaffLeaveRecordsPage({
  today, date, week = [], onDateChange, data, isPending = false, isFetching = false, error, onRetry, onRefresh,
  action, onCancel, onCheckCancel,
}) {
  const [openId, setOpenId] = useState(null)
  const fieldError = error?.code === 'validation_error' ? error.fields?.date?.[0] : null
  const showError = error && !fieldError
  const items = data?.items ?? []
  const { away, pending } = absenceCounts(items)
  const opened = items.find(item => item.id === openId) ?? null
  const first = week[0]?.date
  const last = week[week.length - 1]?.date

  return (
    <section className="rec-page" aria-label="Staff leave records" aria-busy={isFetching}>
      <PageHeader
        title="Leave records"
        actions={<>
          {isFetching && !isPending && <span className="rec-updating" role="status">Updating…</span>}
          <Button size="sm" variant="secondary" isDisabled={isFetching} onPress={onRefresh}>Refresh</Button>
        </>}
      />

      <div className="rec-card rec-picker">
        <div className="rec-picker__bar">
          <Button isIconOnly size="sm" variant="secondary" aria-label="Previous week" onPress={() => onDateChange(shiftDate(date, -7))}>
            <Icon name="chevronLeft" size={16} />
          </Button>
          <Button isIconOnly size="sm" variant="secondary" aria-label="Next week" onPress={() => onDateChange(shiftDate(date, 7))}>
            <Icon name="chevronRight" size={16} />
          </Button>
          <h2 className="rec-picker__range">{first && last ? formatPeriod({ start_date: first, end_date: last }) : ''}</h2>
          <DateField date={date} error={fieldError} onChange={onDateChange} />
          <Button size="sm" variant="secondary" isDisabled={date === today} onPress={() => onDateChange(today)}>Today</Button>
        </div>
        <WeekStrip week={week} date={date} today={today} onSelect={onDateChange} />
      </div>

      <div className="rec-card rec-day-card">
        <header className="rec-day-card__head">
          <h2><time dateTime={date}>{formatLongDate(date)}</time></h2>
          {data && <p>{away === 0 ? 'Nobody away' : `${away} ${away === 1 ? 'person' : 'people'} away`}{pending > 0 && ` · ${pending} pending`} · {items.length} {items.length === 1 ? 'record' : 'records'}</p>}
        </header>
        {isPending ? <SkeletonRows rows={3} />
          : showError ? <EmptyState
            icon={icons.records}
            title="Leave records could not be loaded"
            description="Please try again."
            action={<Button variant="secondary" onPress={onRetry}>Try again</Button>}
          />
            : data && items.length === 0 ? <EmptyState
              icon={icons.tray}
              title="No leave records"
              description={`No staff leave is recorded for ${formatDate(data.date)}.`}
            />
              : data ? (
                <ul className="rec-list">
                  {items.map(item => <RecordRow key={item.id} item={item} onOpen={record => setOpenId(record.id)} />)}
                </ul>
              ) : null}
      </div>
      <RequestDialog
        request={opened}
        onClose={() => setOpenId(null)}
        footer={opened && (opened.can_cancel || action?.id === opened.id) && (
          <CancellationFooter item={opened} action={action} onCancel={onCancel} onCheckCancel={onCheckCancel} />
        )}
      />
    </section>
  )
}
