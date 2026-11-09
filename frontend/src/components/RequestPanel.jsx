import { useState } from 'react'
import { Drawer } from '@heroui/react'

import { formatDate, formatDays, formatPeriod, leaveLabel } from '../lib/leaveFormat'
import Icon from './Icon'
import StatusPill from './StatusPill'
import UserAvatar from './UserAvatar'
import { useScreenHidden } from './screenHidden'

function Tile({ label, value, detail }) {
  return (
    <div className="lf-panel__tile">
      <dt>{label}</dt>
      <dd>{value}{detail && <small>{detail}</small>}</dd>
    </div>
  )
}

/**
 * One request, read in a right-hand panel. Approvals, My leave and Leave records use the same
 * panel and differ only in `footer`. A null `request` closes it. `person` is { id, name,
 * staff_id, department }; pass it when the viewer is looking at someone else's list.
 */
export default function RequestPanel({ request, person, isOwn = false, onClose, children, footer }) {
  // The last request stays in place while the panel slides away.
  const [shown, setShown] = useState(request)
  const hidden = useScreenHidden()
  if (request && request !== shown) setShown(request)
  const item = request ?? shown
  const who = person ?? item?.applicant_summary

  return (
    <Drawer.Backdrop isOpen={Boolean(request) && !hidden} onOpenChange={open => { if (!open) onClose() }}>
      <Drawer.Content placement="right">
        <Drawer.Dialog className="lf-panel" aria-label={item ? `Request #${item.id}` : 'Request'}>
          {item && <>
            <div className="lf-panel__head">
              <div className="lf-panel__status">
                <StatusPill status={item.status} size="lg" />
                <span>Request #{item.id}</span>
              </div>
              <Drawer.CloseTrigger className="lf-panel__close" aria-label="Close request details">
                <Icon name="close" size={18} />
              </Drawer.CloseTrigger>
              <Drawer.Heading className="lf-panel__title">{leaveLabel(item.type)} · {formatPeriod(item)}</Drawer.Heading>
              {who && (
                <p className="lf-panel__person">
                  <UserAvatar id={who.id} name={who.name} size={22} />
                  <strong>{who.name}</strong>
                  {isOwn && <span className="lf-you">You</span>}
                  <span>{who.department} · {who.staff_id}</span>
                </p>
              )}
            </div>
            <div className="lf-panel__body">
              <dl className="lf-panel__tiles">
                <Tile
                  label="Dates"
                  value={formatDate(item.start_date)}
                  detail={item.start_date === item.end_date ? 'Single day' : `to ${formatDate(item.end_date)}`}
                />
                <Tile label="Length" value={formatDays(item.days)} detail="Calendar days" />
              </dl>
              <section className="lf-panel__section">
                <h3>Reason</h3>
                <p>{item.reason || 'None provided'}</p>
              </section>
              {item.approval_comment && (
                <section className="lf-panel__section lf-panel__comment" data-status={item.status}>
                  <h3>Approver comment</h3>
                  <p>{item.approval_comment}</p>
                </section>
              )}
              {children}
            </div>
            {footer && <div className="lf-panel__footer">{footer}</div>}
          </>}
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  )
}
