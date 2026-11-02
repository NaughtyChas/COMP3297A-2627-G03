import { isValidElement } from 'react'
import { EmptyState as HeroEmptyState } from '@heroui/react'

// `icon` is a component (for example icons.approvals) or a ready element.
// `tone` colours the icon disc: neutral, ok or attention. `titleAs` sets the title element (p or h1).
export default function EmptyState({
  icon: Glyph,
  tone = 'neutral',
  title,
  titleAs: Title = 'p',
  description,
  action,
  className,
}) {
  return (
    <HeroEmptyState
      className={['lf-empty', className].filter(Boolean).join(' ')}
      data-tone={tone}
    >
      {Glyph ? (
        <span className="lf-empty__icon" aria-hidden="true">
          {isValidElement(Glyph) ? Glyph : <Glyph width={20} height={20} />}
        </span>
      ) : null}
      <Title className="lf-empty__title">{title}</Title>
      {description ? <p className="lf-empty__description">{description}</p> : null}
      {action ? <div className="lf-empty__action">{action}</div> : null}
    </HeroEmptyState>
  )
}
