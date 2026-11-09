import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@heroui/react'
import { apiRequest, resetCsrf } from '../../api/client'
import { queryKeys } from '../../api/query'
import { useSession } from '../auth/SessionProvider'
import { AuthenticatedLayout } from '../auth/SessionScreens'
import AccountsPage from './AccountsPage'
import CreateAccountForm from './CreateAccountForm'
import { validateCurrentUser } from '../auth/sessionApi'

function AccountList({ viewer }) {
  const [selectedId, setSelectedId] = useState(null)
  const [form, setForm] = useState(null)
  const [notice, setNotice] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const [checking, setChecking] = useState(false)
  const client = useQueryClient()
  const accounts = useQuery({
    queryKey: queryKeys.accounts(viewer.id),
    enabled: !form,
    queryFn: async ({ signal }) => {
      const result = await apiRequest('/accounts/', { signal })
      if (!Array.isArray(result?.items)) throw new Error('Invalid account list response.')
      return result.items
    },
  })

  async function save(payload) {
    let saved
    try {
      saved = validateCurrentUser(await apiRequest(form.id ? `/accounts/${form.id}/` : '/accounts/', {
        method: form.id ? 'PATCH' : 'POST', body: payload,
      }))
    } catch (error) {
      if (error.code === 'validation_error') throw error
      setForm(null)
      setUncertain(true)
      setNotice('Saving could not be confirmed. Reload accounts before making further changes.')
      return
    }
    if (saved.id === viewer.id) {
      resetCsrf()
      client.setQueryData(queryKeys.currentUser, saved)
    }
    setSelectedId(saved.id)
    setForm(null)
    setNotice('Account saved.')
    // The queue and date records show profile details, so they reload when next opened.
    await client.invalidateQueries({ queryKey: ['users', viewer.id], refetchType: 'none' })
    await accounts.refetch()
  }

  async function reconcile() {
    setChecking(true)
    try {
      resetCsrf()
      const user = validateCurrentUser(await apiRequest('/auth/me/'))
      // Recheck shared identity even when the uncertain write changed our email/password.
      if (user.id !== viewer.id || user.role !== 'APPROVER') {
        await client.invalidateQueries({ queryKey: queryKeys.currentUser })
        return
      }
      client.setQueryData(queryKeys.currentUser, user)
      const result = await accounts.refetch()
      if (result.isError) throw result.error
      setUncertain(false)
      setNotice('Accounts reloaded. Check the details before making further changes. Password changes can be checked by signing in again.')
    } catch {
      setNotice('Accounts could not be reloaded. Please try again.')
      await client.invalidateQueries({ queryKey: queryKeys.currentUser })
    } finally {
      setChecking(false)
    }
  }

  const selected = accounts.data?.find(account => account.id === selectedId)
  return <>
    {notice && <p role="status">{notice}</p>}
    {uncertain ? <Button isDisabled={checking} onPress={reconcile}>Reload accounts</Button>
      : form ? <CreateAccountForm key={form.id || 'create'} account={form.id ? form : undefined}
        onCreate={save} onCancel={() => setForm(null)} />
        : !accounts.isPending && !accounts.isFetching && !accounts.error && <div className="accounts-create-toolbar">
          <Button onPress={() => { setForm({}); setNotice('') }}>Create staff account</Button>
          {selected && <Button variant="secondary" onPress={() => { setForm(selected); setNotice('') }}>Edit selected account</Button>}
        </div>}
    {!form && <AccountsPage viewer={viewer} accounts={accounts.data} selectedId={selectedId}
    onSelect={setSelectedId} isPending={accounts.isPending || accounts.isFetching}
    error={accounts.error} onRetry={() => accounts.refetch()} />}
  </>
}

export default function SessionAccounts() {
  const { user } = useSession()
  return <AuthenticatedLayout>
    {user?.role === 'APPROVER'
      ? <AccountList key={user.id} viewer={user} />
      : <AccountsPage viewer={user} />}
  </AuthenticatedLayout>
}
