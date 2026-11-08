import { icons } from './icons'

// Renders an icon by key from icons.js. Decorative unless a label is passed.
export default function Icon({ name, size = 16, label, className, ...rest }) {
  const Glyph = icons[name]
  if (!Glyph) return null
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true }
  return <Glyph width={size} height={size} className={className} {...a11y} {...rest} />
}
