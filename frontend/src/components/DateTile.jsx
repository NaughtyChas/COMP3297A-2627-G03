const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Reads a YYYY-MM-DD string field by field. It never goes through Date, so no timezone shift.
export function parseDateParts(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ''))
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return { year, month, day, monthLabel: MONTHS[month - 1] }
}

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
