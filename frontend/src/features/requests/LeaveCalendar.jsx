import { useMemo, useState } from 'react'
import { I18nProvider, RangeCalendar } from '@heroui/react'
import { parseDate } from '@internationalized/date'

import { Icon } from '../../components'
import { useMediaQuery } from '../../lib/useMediaQuery'

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function Day({ date, marks, start, end }) {
  const iso = date.toString()
  const mark = marks.get(iso)
  const overlaps = Boolean(mark && start && end && iso >= start && iso <= end)
  return (
    <RangeCalendar.Cell date={date} data-mark={mark} data-overlap={overlaps || undefined}>
      {({ formattedDate }) => (
        <>
          {formattedDate}
          {mark && <span className="rq-cal__dot" data-mark={mark} aria-hidden="true" />}
        </>
      )}
    </RangeCalendar.Cell>
  )
}

/**
 * Pick a range by two clicks, a drag or the arrow keys; React Aria owns the keyboard and focus.
 * The week starts on Monday, and `earliest` greys out days that a rule rules out for good.
 */
export default function LeaveCalendar({ start, end, earliest, today, marks, isDisabled, onChange }) {
  const months = useMediaQuery('(min-width: 1260px)') ? 2 : 1
  const value = useMemo(() => (start && end && start <= end
    ? { start: parseDate(start), end: parseDate(end) }
    : null), [start, end])
  const [opensAt] = useState(() => parseDate(start || today))

  return (
    <I18nProvider locale="en-GB">
      <RangeCalendar
        className="rq-cal"
        aria-label="Leave dates"
        value={value}
        minValue={earliest ? parseDate(earliest) : undefined}
        defaultFocusedValue={opensAt}
        visibleDuration={{ months }}
        pageBehavior="single"
        isDisabled={isDisabled}
        onChange={range => onChange(range.start.toString(), range.end.toString())}
      >
        {({ state }) => (
          <>
            <div className="rq-cal__nav">
              <RangeCalendar.NavButton slot="previous" aria-label="Previous month"><Icon name="chevronLeft" size={16} /></RangeCalendar.NavButton>
              <RangeCalendar.NavButton slot="next" aria-label="Next month"><Icon name="chevronRight" size={16} /></RangeCalendar.NavButton>
            </div>
            <div className="rq-cal__months">
              {Array.from({ length: months }, (_, offset) => {
                const month = state.visibleRange.start.add({ months: offset })
                return (
                  <div className="rq-cal__month" key={offset}>
                    <p className="rq-cal__title" aria-live={offset === 0 ? 'polite' : undefined}>{MONTH_NAMES[month.month - 1]} {month.year}</p>
                    <RangeCalendar.Grid offset={{ months: offset }} weekdayStyle="short">
                      <RangeCalendar.GridHeader>
                        {day => <RangeCalendar.HeaderCell>{day}</RangeCalendar.HeaderCell>}
                      </RangeCalendar.GridHeader>
                      <RangeCalendar.GridBody>
                        {date => <Day date={date} marks={marks} start={start} end={end} />}
                      </RangeCalendar.GridBody>
                    </RangeCalendar.Grid>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </RangeCalendar>
    </I18nProvider>
  )
}
