// Page title row. `title` may be a node, for example a title with a count badge.
export default function PageHeader({ title, description, actions, className }) {
  return (
    <header className={['lf-page-header', className].filter(Boolean).join(' ')}>
      <div className="lf-page-header__text">
        <h1 className="lf-title">{title}</h1>
        {description ? <p className="lf-page-header__description">{description}</p> : null}
      </div>
      {actions ? <div className="lf-page-header__actions">{actions}</div> : null}
    </header>
  )
}
