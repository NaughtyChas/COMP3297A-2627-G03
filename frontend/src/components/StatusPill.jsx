import { Chip } from '@heroui/react'

// Backend status values; the colour pairs follow the shared status rules.
const STATUS = {
  PENDING: { label: 'Pending', color: 'warning' },
  APPROVED: { label: 'Approved', color: 'success' },
  REJECTED: { label: 'Rejected', color: 'danger' },
  CANCELLED: { label: 'Cancelled', color: 'default' },
}

export const STATUS_LABELS = Object.fromEntries(
  Object.entries(STATUS).map(([key, { label }]) => [key, label]),
)

export default function StatusPill({ status, size = 'md', className }) {
  const known = STATUS[status]
  // An unknown value still renders, in the neutral style, so a new backend status is visible.
  const { label, color } = known ?? { label: String(status ?? ''), color: 'default' }
  return (
    <Chip
      color={color}
      variant="soft"
      className={['lf-pill', className].filter(Boolean).join(' ')}
      data-status={known ? status : 'CANCELLED'}
      data-size={size}
    >
      <span className="lf-pill__dot" aria-hidden="true" />
      <Chip.Label>{label}</Chip.Label>
    </Chip>
  )
}
