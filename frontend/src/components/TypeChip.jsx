import { LEAVE_SHORT_LABELS } from '../lib/leaveFormat'

// Annual or Sick, in the type's own colour.
export default function TypeChip({ type }) {
  return <span className="lf-type" data-type={type}>{LEAVE_SHORT_LABELS[type] ?? String(type ?? '')}</span>
}
