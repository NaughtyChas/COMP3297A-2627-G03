import { Avatar } from '@heroui/react'

const SIZES = [20, 22, 24, 32, 56]

export function getInitials(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return Array.from(words[0]).slice(0, 2).join('').toUpperCase()
  const first = Array.from(words[0])[0]
  const last = Array.from(words[words.length - 1])[0]
  return (first + last).toUpperCase()
}

// Tint N is id % 6. Without a numeric id, a stable hash of the name keeps colours varied.
export function tintIndex(id, name = '') {
  if (Number.isInteger(id)) return ((id % 6) + 6) % 6
  let hash = 0
  for (const char of String(name)) hash = (hash * 31 + char.codePointAt(0)) % 6
  return hash
}

export default function UserAvatar({ name, id, size = 32, className }) {
  const px = SIZES.includes(size) ? size : 32
  return (
    <Avatar
      className={['lf-avatar', className].filter(Boolean).join(' ')}
      data-size={px}
      data-tint={tintIndex(id, name)}
      title={name}
    >
      <Avatar.Fallback aria-hidden="true">{getInitials(name)}</Avatar.Fallback>
    </Avatar>
  )
}
