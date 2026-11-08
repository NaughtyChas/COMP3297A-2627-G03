const timeZone = 'Asia/Hong_Kong'

export function businessToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const value = type => parts.find(part => part.type === type).value
  return `${value('year')}-${value('month')}-${value('day')}`
}

/** Display only. The backend owns business-date eligibility and validation. */
export function formatBusinessDate(isoDate) {
  const date = new Date(`${isoDate}T00:00:00+08:00`)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, weekday: 'short', day: 'numeric', month: 'short',
  }).formatToParts(date)
  const value = type => parts.find(part => part.type === type).value
  return `${value('weekday')} ${value('day')} ${value('month')}`
}
