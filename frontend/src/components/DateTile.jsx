import { parseDateParts } from '../lib/leaveFormat'

export { parseDateParts }

// `soon` tints the month with the attention colour for starts within a few days.
export default function DateTile({ date, soon = false, className }) {
  const parts = parseDateParts(date)
  const text = parts ? `${parts.day} ${parts.monthLabel} ${parts.year}` : 'Date unavailable'
  return (
    <time
      className={['lf-date', className].filter(Boolean).join(' ')}
      dateTime={parts ? date : undefined}
      data-soon={soon ? 'true' : undefined}
    >
      <span className="sr-only">{text}</span>
      <span className="lf-date__month" aria-hidden="true">
        {parts ? parts.monthLabel : '–'}
      </span>
      <span className="lf-date__day" aria-hidden="true">
        {parts ? parts.day : '–'}
      </span>
    </time>
  )
}
