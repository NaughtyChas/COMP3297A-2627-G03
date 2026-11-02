import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import { queryKeys } from '../../api/query'
import { useSession } from '../auth/SessionProvider'
import { AuthenticatedLayout } from '../auth/SessionScreens'
import AccountsPage from './AccountsPage'

function AccountList({ viewer }) {
  const [selectedId, setSelectedId] = useState(null)
  const accounts = useQuery({
    queryKey: queryKeys.accounts(viewer.id),
    queryFn: async ({ signal }) => {
      const result = await apiRequest('/accounts/', { signal })
      if (!Array.isArray(result?.items)) throw new Error('Invalid account list response.')
      return result.items
    },
  })
  return <AccountsPage viewer={viewer} accounts={accounts.data} selectedId={selectedId}
    onSelect={setSelectedId} isPending={accounts.isPending || accounts.isFetching}
    error={accounts.error} onRetry={() => accounts.refetch()} />
}

export default function SessionAccounts() {
  const { user } = useSession()
  return <AuthenticatedLayout>
    {user?.role === 'APPROVER'
      ? <AccountList key={user.id} viewer={user} />
      : <AccountsPage viewer={user} />}
  </AuthenticatedLayout>
}
