import { LEAVE_SHORT_LABELS } from '../lib/leaveFormat'

// Every leave type keeps a stable label and its own colour.
export default function TypeChip({ type }) {
  return <span className="lf-type" data-type={type}>{LEAVE_SHORT_LABELS[type] ?? String(type ?? '')}</span>
}
