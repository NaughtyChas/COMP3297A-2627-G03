import { Button, Card, FieldError, Form, Input, Label, TextField } from '@heroui/react'

import { DateTile, EmptyState, PageHeader, SkeletonRows, StatusPill, UserAvatar, icons } from '../../components'
import './records.css'

const leaveLabels = { ANNUAL: 'Annual leave', SICK: 'Sick leave' }

function formatPeriod(item) {
  if (item.start_date === item.end_date) return item.start_date
  return `${item.start_date} – ${item.end_date}`
}

function RecordRow({ item }) {
  const person = item.applicant_summary
  return <li>
    <Card className="records-row">
      <Card.Content>
        <DateTile date={item.start_date} />
        <div className="records-person">
          <UserAvatar id={person.id} name={person.name} size={32} />
          <div>
            <h2>{person.name}</h2>
            <p>{person.staff_id} · {person.department}</p>
          </div>
        </div>
        <dl className="records-details">
          <div><dt>Leave</dt><dd>{leaveLabels[item.type]}</dd></div>
          <div><dt>Period</dt><dd><time dateTime={item.start_date}>{formatPeriod(item)}</time></dd></div>
          <div><dt>Days</dt><dd>{item.days}</dd></div>
        </dl>
        <StatusPill status={item.status} />
      </Card.Content>
    </Card>
  </li>
}

export default function StaffLeaveRecordsPage({
  draftDate, onDraftDateChange, onSearch, appliedDate, data, isPending = false,
  isFetching = false, error, onRetry,
}) {
  const fieldError = error?.code === 'validation_error' ? error.fields?.date?.[0] : null
  const showError = error && !fieldError
  const items = data?.items ?? []

  return <section className="records-page" aria-label="Staff leave records" aria-busy={isPending || isFetching}>
    <p className="lf-caption records-eyebrow">APPROVER</p>
    <PageHeader title="Staff leave records" description="View staff leave recorded for a selected date." />

    <Card className="records-filter-card">
      <Card.Content>
        <Form className="records-filter" onSubmit={onSearch} validationErrors={fieldError ? { date: [fieldError] } : undefined}>
          <TextField name="date" type="date" isRequired value={draftDate} onChange={onDraftDateChange}>
            <Label>Date</Label>
            <Input />
            <FieldError />
          </TextField>
          <Button type="submit" isDisabled={isFetching}>View records</Button>
        </Form>
      </Card.Content>
    </Card>

    {!appliedDate ? <EmptyState
      icon={icons.records}
      title="Choose a date"
      description="Select a date to view staff leave records."
    /> : isPending ? <Card className="records-state"><Card.Content><SkeletonRows rows={3} /></Card.Content></Card>
      : showError ? <EmptyState
        icon={icons.records}
        title="Leave records could not be loaded"
        description="Please try again."
        action={<Button variant="secondary" onPress={onRetry}>Try again</Button>}
      /> : data && items.length === 0 ? <EmptyState
        icon={icons.tray}
        title="No leave records"
        description={`No staff leave is recorded for ${data.date}.`}
      /> : data ? <>
        <div className="records-summary">
          <h2>Records for <time dateTime={data.date}>{data.date}</time></h2>
          <span>{items.length} {items.length === 1 ? 'record' : 'records'}</span>
        </div>
        <ul className="records-list">
          {items.map(item => <RecordRow key={item.id} item={item} />)}
        </ul>
      </> : null}
  </section>
}
