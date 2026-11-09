import { useState } from 'react'
import { useQueries } from '@tanstack/react-query'

import { queryKeys } from '../../api/query'
import { PageHeader } from '../../components'
import { businessToday, mondayOf, shiftDate } from '../../lib/businessDate'
import { AuthenticatedLayout } from '../auth/SessionScreens'
import { useSession } from '../auth/SessionProvider'
import StaffLeaveRecordsPage from './StaffLeaveRecordsPage'
import { getStaffLeave } from './recordsApi'
import './records.css'

const WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6]

function RecordsQuery({ viewer }) {
  const today = businessToday()
  const [date, setDate] = useState(today)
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

  return <StaffLeaveRecordsPage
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
  />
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
