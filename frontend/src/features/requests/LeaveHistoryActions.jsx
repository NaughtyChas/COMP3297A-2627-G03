import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { appPaths } from '../../app/routes'
import { queryKeys } from '../../api/query'
import LeaveHistoryPage from './LeaveHistoryPage'
import { cancelOwnLeave, fetchOwnLeave } from './leaveActions'

/** Owns applicant mutations; #25's history component only presents the rows. */
export default function LeaveHistoryActions({ user }) {
  const navigate = useNavigate()
  const client = useQueryClient()
  const lock = useRef(false)
  const [action, setAction] = useState(null)
  const cancel = useMutation({ mutationFn: item => cancelOwnLeave(item.id, user.id) })

  function refreshPrivateViews() {
    void client.invalidateQueries({ queryKey: ['users', user.id] })
  }

  async function cancelRequest(item) {
    if (lock.current || !item.can_cancel) return
    if (!window.confirm(`Cancel ${item.type === 'ANNUAL' ? 'Annual' : 'Sick'} leave from ${item.start_date} to ${item.end_date}? This cannot be undone.`)) return
    lock.current = true
    setAction({ id: item.id, phase: 'pending', message: '' })
    try {
      const record = await cancel.mutateAsync(item)
      client.setQueryData(queryKeys.leaveDetail(user.id, item.id), record)
      setAction({ id: item.id, phase: 'success', message: 'Request cancelled. Your balance and history are updating.' })
      refreshPrivateViews()
    } catch (error) {
      if (error.status === undefined || error.status >= 500) {
        setAction({ id: item.id, phase: 'uncertain', message: 'We could not confirm cancellation. Check the request status before trying again.' })
      } else {
        setAction({ id: item.id, phase: 'error', message: error.message || 'Cancellation was refused.' })
        if (error.code === 'state_conflict' || error.status === 404) refreshPrivateViews()
      }
    } finally {
      lock.current = false
    }
  }

  async function checkCancellation(item) {
    if (lock.current) return
    lock.current = true
    setAction({ id: item.id, phase: 'checking', message: '' })
    try {
      const current = await fetchOwnLeave(item.id, user.id)
      if (current.status === 'CANCELLED') {
        setAction({ id: item.id, phase: 'success', message: 'Request cancelled. Your balance and history are updating.' })
      } else {
        setAction({ id: item.id, phase: 'error', message: current.can_cancel
          ? 'The request is still active. You can try cancelling again.'
          : `The request is now ${current.status} and cannot be cancelled.` })
      }
      refreshPrivateViews()
    } catch {
      setAction({ id: item.id, phase: 'uncertain', message: 'Status could not be checked. Try again before cancelling.' })
    } finally {
      lock.current = false
    }
  }

  return <LeaveHistoryPage
    user={user}
    onEdit={item => navigate(appPaths.requestEdit(item.id))}
    onCancel={cancelRequest}
    onCheckCancel={checkCancellation}
    action={action}
  />
}
