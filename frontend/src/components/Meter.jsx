// Above this many days, single pips get too thin to read, so the meter becomes a plain bar.
const MAX_PIPS = 40

/**
 * Days as a row of pips. `parts` run left to right, for example approved then pending, and
 * whatever is left stays empty. Decorative: the caller writes the same figures as text.
 */
export default function Meter({ total, parts, tone = 'annual' }) {
  const size = Number.isSafeInteger(total) && total > 0 ? total : 0
  if (!size) return <div className="lf-meter" data-tone={tone} aria-hidden="true" />
  if (size > MAX_PIPS) {
    return (
      <div className="lf-meter lf-meter--bar" data-tone={tone} aria-hidden="true">
        {parts.map(part => (
          <span key={part.kind} data-kind={part.kind} style={{ width: `${Math.min(part.value / size, 1) * 100}%` }} />
        ))}
      </div>
    )
  }
  const pips = []
  for (const part of parts) {
    for (let index = 0; index < part.value && pips.length < size; index += 1) pips.push(part.kind)
  }
  while (pips.length < size) pips.push('empty')
  return (
    <div className="lf-meter" data-tone={tone} aria-hidden="true">
      {pips.map((kind, index) => <span key={index} data-kind={kind} />)}
    </div>
  )
}
