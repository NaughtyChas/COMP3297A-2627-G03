import { useState } from 'react'
import { Modal } from '@heroui/react'

import { formatDays, formatPeriod, leaveLabel } from '../lib/leaveFormat'
import Icon from './Icon'
import StatusPill from './StatusPill'
import UserAvatar from './UserAvatar'
import { useScreenHidden } from './screenHidden'

/**
 * One request, read in a dialog as tall as its content. Approvals, My leave and Leave records
 * use the same dialog and differ only in `footer`. A null `request` closes it. `person` is
 * { id, name, staff_id, department }; pass it when the viewer is looking at someone else's list.
 */
export default function RequestDialog({ request, person, isOwn = false, onClose, children, footer }) {
  // The last request stays in place while the dialog animates out.
  const [shown, setShown] = useState(request)
  const hidden = useScreenHidden()
  if (request && request !== shown) setShown(request)
  const item = request ?? shown
  const who = person ?? item?.applicant_summary

  return (
    <Modal.Backdrop isOpen={Boolean(request) && !hidden} onOpenChange={open => { if (!open) onClose() }}>
      <Modal.Container placement="top" className="lf-request-wrap">
        <Modal.Dialog className="lf-panel lf-request" aria-label={item ? `Request #${item.id}` : 'Request'}>
          {item && <>
            <div className="lf-panel__head">
              <div className="lf-panel__status">
                <StatusPill status={item.status} size="lg" />
                <span>Request #{item.id}</span>
              </div>
              <Modal.CloseTrigger className="lf-panel__close" aria-label="Close request details">
                <Icon name="close" size={18} />
              </Modal.CloseTrigger>
              <Modal.Heading className="lf-panel__title">
                {leaveLabel(item.type)} · {formatPeriod(item)} · {formatDays(item.days)}
              </Modal.Heading>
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
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  )
}
