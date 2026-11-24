import { useRef, useState } from 'react'
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '../../api/query'
import { PageHeader, STATUS_LABELS, useConfirm } from '../../components'
import { businessToday, mondayOf, shiftDate } from '../../lib/businessDate'
import { formatPeriod, leaveLabel } from '../../lib/leaveFormat'
import { AuthenticatedLayout } from '../auth/SessionScreens'
import { useSession } from '../auth/SessionProvider'
import { cancelLeave } from '../requests/leaveActions'
import StaffLeaveRecordsPage from './StaffLeaveRecordsPage'
import { getStaffLeave } from './recordsApi'
import './records.css'

const WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6]

function RecordsQuery({ viewer }) {
  const today = businessToday()
  const [date, setDate] = useState(today)
  const [action, setAction] = useState(null)
  const lock = useRef(false)
  const client = useQueryClient()
  const [confirm, confirmDialog] = useConfirm()
  const cancel = useMutation({ mutationFn: item => cancelLeave(item.id, item.applicant) })
  const monday = mondayOf(date)
  const days = WEEK_DAYS.map(offset => shiftDate(monday, offset))
  // Each day shares its cache entry with the list below, so changing day costs no extra read.
  const queries = useQueries({
    queries: days.map(day => ({
      queryKey: queryKeys.staffLeave(viewer.id, day),
      queryFn: ({ signal }) => getStaffLeave(day, signal),
    })),
  })
  const selected = queries[days.indexOf(date)]
  const week = days.map((day, index) => ({ date: day, query: queries[index] }))

  function patchRecord(record) {
    client.setQueriesData({ queryKey: ['users', viewer.id, 'staff-leave'] }, current => {
      if (!Array.isArray(current?.items)) return current
      return { ...current, items: current.items.map(item => item.id === record.id ? { ...item, ...record } : item) }
    })
  }

  async function refreshRelated(item) {
    const invalidations = [client.invalidateQueries({ queryKey: ['users', viewer.id] })]
    if (item.applicant !== viewer.id) {
      invalidations.push(client.invalidateQueries({ queryKey: ['users', item.applicant] }))
    }
    await Promise.all(invalidations)
  }

  async function reconcileCancellation(item) {
    setAction({ id: item.id, phase: 'checking', message: 'Checking the record status…' })
    const result = await selected.refetch()
    if (result.isError) {
      setAction({ id: item.id, phase: 'uncertain', message: 'The status could not be checked. Check again before cancelling.' })
      return
    }
    const current = result.data?.items.find(record => record.id === item.id)
    if (!current) {
      setAction({ id: item.id, phase: 'uncertain', message: 'The record was not returned. Refresh the date before cancelling.' })
      return
    }
    if (current.status === 'CANCELLED') {
      setAction({ id: item.id, phase: 'success', message: 'Leave cancelled. Related views are updating.' })
      await refreshRelated(item)
      return
    }
    setAction({
      id: item.id,
      phase: 'error',
      message: current.can_cancel
        ? 'The leave is still active. You can try cancelling again.'
        : `The leave is now ${STATUS_LABELS[current.status] ?? current.status} and cannot be cancelled.`,
    })
    await refreshRelated(item)
  }

  async function cancelRecord(item) {
    if (lock.current || !item.can_cancel) return
    const person = item.applicant === viewer.id ? 'your' : `${item.applicant_summary.name}'s`
    const agreed = await confirm({
      title: `Cancel ${person} ${leaveLabel(item.type).toLowerCase()}?`,
      body: `${formatPeriod(item)}. This cannot be undone.`,
      confirmLabel: 'Cancel leave',
      cancelLabel: 'Keep leave',
      danger: true,
    })
    if (!agreed || lock.current) return
    lock.current = true
    setAction({ id: item.id, phase: 'pending', message: '' })
    try {
      const record = await cancel.mutateAsync(item)
      patchRecord(record)
      setAction({ id: item.id, phase: 'success', message: 'Leave cancelled. Related views are updating.' })
      await refreshRelated(item)
    } catch (error) {
      if (error.status === undefined || error.status >= 500) {
        await reconcileCancellation(item)
      } else {
        setAction({ id: item.id, phase: 'error', message: error.message || 'Cancellation was refused.' })
        await refreshRelated(item)
      }
    } finally {
      lock.current = false
    }
  }

  async function checkCancellation(item) {
    if (lock.current) return
    lock.current = true
    try {
      await reconcileCancellation(item)
    } finally {
      lock.current = false
    }
  }

  return <>
    <StaffLeaveRecordsPage
      today={today}
      date={date}
      week={week}
      onDateChange={setDate}
      data={selected.data}
      isPending={selected.isPending}
      isFetching={queries.some(query => query.isFetching)}
      error={selected.error}
      onRetry={() => selected.refetch()}
      onRefresh={() => queries.forEach(query => query.refetch())}
      action={action}
      onCancel={cancelRecord}
      onCheckCancel={checkCancellation}
    />
    {confirmDialog}
  </>
}

export default function SessionStaffLeave() {
  const { user } = useSession()
  return <AuthenticatedLayout>
    {user?.role === 'APPROVER' ? <RecordsQuery key={user.id} viewer={user} /> : <section className="rec-page">
      <PageHeader title="Leave records" />
      <div className="rec-card rec-state">
        <div role="alert"><h2>Leave records are for the Approver</h2><p>You can view your own leave from My leave.</p></div>
      </div>
    </section>}
  </AuthenticatedLayout>
}
