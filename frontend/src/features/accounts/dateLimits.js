// Match Django's Asia/Hong_Kong calendar, independent of browser timezone.
export function accountDateLimits(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(({ type, value }) => [type, value]))
  const today = `${parts.year}-${parts.month}-${parts.day}`
  const yesterday = new Date(`${today}T00:00:00Z`)
  yesterday.setUTCDate(yesterday.getUTCDate() - 1)
  return { minYear: 1900, maxYear: Number(parts.year), maxBirthday: yesterday.toISOString().slice(0, 10) }
}
