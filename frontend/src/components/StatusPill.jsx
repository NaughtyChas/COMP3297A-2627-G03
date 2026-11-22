import { Chip } from '@heroui/react'

import { LEAVE_STATUS_LABELS } from '../lib/leaveFormat'

// Backend status values; the colour pairs follow the shared status rules.
const STATUS_COLORS = {
  PENDING: 'warning',
  APPROVED: 'success',
  AUTO_APPROVED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'default',
}

export const STATUS_LABELS = LEAVE_STATUS_LABELS

export default function StatusPill({ status, size = 'md', className }) {
  const known = Object.hasOwn(STATUS_LABELS, status)
  // An unknown value still renders, in the neutral style, so a new backend status is visible.
  const label = known ? STATUS_LABELS[status] : String(status ?? '')
  const color = known ? STATUS_COLORS[status] : 'default'
  return (
    <Chip
      color={color}
      variant="soft"
      className={['lf-pill', className].filter(Boolean).join(' ')}
      data-status={String(status ?? '')}
      data-size={size}
    >
      <span className="lf-pill__dot" aria-hidden="true" />
      <Chip.Label>{label}</Chip.Label>
    </Chip>
  )
}
