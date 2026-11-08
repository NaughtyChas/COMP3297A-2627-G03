import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Card } from '@heroui/react'

import { queryKeys } from '../../api/query'
import { PageHeader } from '../../components'
import { AuthenticatedLayout } from '../auth/SessionScreens'
import { useSession } from '../auth/SessionProvider'
import StaffLeaveRecordsPage from './StaffLeaveRecordsPage'
import { getStaffLeave } from './recordsApi'
import './records.css'

function RecordsQuery({ viewer }) {
  const [draftDate, setDraftDate] = useState('')
  const [appliedDate, setAppliedDate] = useState('')
  const records = useQuery({
    queryKey: queryKeys.staffLeave(viewer.id, appliedDate),
    queryFn: ({ signal }) => getStaffLeave(appliedDate, signal),
    enabled: Boolean(appliedDate),
  })

  function search(event) {
    event.preventDefault()
    if (!event.currentTarget.checkValidity()) {
      event.currentTarget.querySelector(':invalid')?.focus()
      return
    }
    if (draftDate === appliedDate) records.refetch()
    else setAppliedDate(draftDate)
  }

  return <StaffLeaveRecordsPage
    draftDate={draftDate}
    onDraftDateChange={value => setDraftDate(value)}
    onSearch={search}
    appliedDate={appliedDate}
    data={records.data}
    isPending={records.isPending && records.fetchStatus === 'fetching'}
    isFetching={records.isFetching}
    error={records.error}
    onRetry={() => records.refetch()}
  />
}

export default function SessionStaffLeave() {
  const { user } = useSession()
  return <AuthenticatedLayout>
    {user?.role === 'APPROVER' ? <RecordsQuery key={user.id} viewer={user} /> : <section className="records-page">
      <p className="lf-caption records-eyebrow">APPROVER</p>
      <PageHeader title="Staff leave records" description="View staff leave recorded for a selected date." />
      <Card className="records-state"><Card.Content>
        <div role="alert"><h2>Leave records are for the Approver</h2><p>You can view your own leave from My leave.</p></div>
      </Card.Content></Card>
    </section>}
  </AuthenticatedLayout>
}
