import { Button } from '@heroui/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'

import { createQueryClient, queryKeys } from '../../api/query'
import '../../styles.css'
import { DashboardSummary } from './DashboardSummary'

const queryClient = createQueryClient()
const sampleSummary = {
  annual_leave_quota: 12,
  annual_leave_balance: 7,
  sick_days_taken: 2,
  pending_application_count: 3,
}

for (const userId of [1, 2]) {
  queryClient.setQueryDefaults(queryKeys.dashboard(userId), {
    staleTime: Infinity,
  })
  queryClient.setQueryData(queryKeys.dashboard(userId), sampleSummary)
}

function DashboardPreview() {
  const [role, setRole] = useState('STAFF')
  const user = { id: role === 'STAFF' ? 1 : 2, role }

  return (
    <main className="mx-auto max-w-5xl">
      <p className="eyebrow">DEVELOPMENT PREVIEW</p>
      <h1>Dashboard summary</h1>
      <p className="intro">
        Fictional figures for reviewing the layout. The application will use the
        real dashboard API.
      </p>
      <div className="mb-8 flex gap-3" aria-label="Preview account role">
        <Button
          variant={role === 'STAFF' ? 'primary' : 'secondary'}
          onPress={() => setRole('STAFF')}
        >
          Staff
        </Button>
        <Button
          variant={role === 'APPROVER' ? 'primary' : 'secondary'}
          onPress={() => setRole('APPROVER')}
        >
          Approver
        </Button>
      </div>
      <DashboardSummary user={user} />
    </main>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <DashboardPreview />
    </QueryClientProvider>
  </StrictMode>,
)
