import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Drawer } from '@heroui/react'
import { apiRequest, resetCsrf } from '../../api/client'
import { queryKeys } from '../../api/query'
import { Icon, UserAvatar, useScreenHidden } from '../../components'
import { useSession } from '../auth/SessionProvider'
import { AuthenticatedLayout } from '../auth/SessionScreens'
import AccountsPage, { AccountDetails } from './AccountsPage'
import CreateAccountForm from './CreateAccountForm'
import { validateCurrentUser } from '../auth/sessionApi'

/** The right-hand drawer holds one account's details, or the create and edit form. */
function AccountDrawer({ selected, viewer, form, draft, canEdit, onEdit, onClose, onSave, onFormCancel }) {
  const hidden = useScreenHidden()
  const isOpen = Boolean(form || selected) && !hidden
  return (
    // The form can hold unsaved input, so only its own buttons may close it.
    <Drawer.Backdrop
      isOpen={isOpen}
      onOpenChange={open => { if (!open) onClose() }}
      isDismissable={!form}
      isKeyboardDismissDisabled={Boolean(form)}
    >
      <Drawer.Content placement="right">
        <Drawer.Dialog className="lf-panel" aria-label={form ? 'Account form' : 'Account details'}>
          {form ? (
            <CreateAccountForm key={form.id || 'create'} account={form.id ? form : undefined} draft={draft} onCreate={onSave} onCancel={onFormCancel} />
          ) : selected ? <>
            <div className="lf-panel__head">
              <div className="ac-drawer__who">
                <UserAvatar id={selected.id} name={selected.name} size={32} />
                <div>
                  <Drawer.Heading className="lf-panel__title">{selected.name}</Drawer.Heading>
                  {selected.id === viewer.id && <span className="lf-you">Your account</span>}
                </div>
              </div>
              <Drawer.CloseTrigger className="lf-panel__close" aria-label="Close account details">
                <Icon name="close" size={18} />
              </Drawer.CloseTrigger>
            </div>
            <div className="lf-panel__body"><AccountDetails account={selected} /></div>
            <div className="lf-panel__footer ac-form__actions">
              {canEdit
                ? <Button onPress={onEdit}>Edit</Button>
                : <p className="ac-form__locked">Reload accounts before making further changes.</p>}
            </div>
          </> : null}
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  )
}

function AccountList({ viewer }) {
  const [selectedId, setSelectedId] = useState(null)
  const [form, setForm] = useState(null)
  const [notice, setNotice] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const [checking, setChecking] = useState(false)
  const draft = useRef(null)
  const client = useQueryClient()
  const accounts = useQuery({
    queryKey: queryKeys.accounts(viewer.id),
    queryFn: async ({ signal }) => {
      const result = await apiRequest('/accounts/', { signal })
      if (!Array.isArray(result?.items)) throw new Error('Invalid account list response.')
      return result.items
    },
  })

  function openForm(account) {
    draft.current = null
    setForm(account)
    setNotice('')
  }

  async function save(payload) {
    let saved
    try {
      saved = validateCurrentUser(await apiRequest(form.id ? `/accounts/${form.id}/` : '/accounts/', {
        method: form.id ? 'PATCH' : 'POST', body: payload,
      }))
    } catch (error) {
      if (error.code === 'validation_error') throw error
      setForm(null)
      setSelectedId(null)
      setUncertain(true)
      setNotice('Saving could not be confirmed. Reload accounts before making further changes.')
      return
    }
    if (saved.id === viewer.id) {
      resetCsrf()
      client.setQueryData(queryKeys.currentUser, saved)
    }
    setSelectedId(null)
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

  const selected = accounts.data?.find(account => account.id === selectedId) ?? null
  const showActions = !accounts.isPending && !accounts.error
  return <>
    <AccountsPage
      viewer={viewer}
      accounts={accounts.data}
      onSelect={id => { setSelectedId(id); setNotice('') }}
      isPending={accounts.isPending}
      error={accounts.error}
      onRetry={() => accounts.refetch()}
      notice={notice && <p className="ac-notice" role="status">{notice}</p>}
      actions={uncertain
        ? <Button isDisabled={checking} onPress={reconcile}>Reload accounts</Button>
        : showActions && <Button onPress={() => { setSelectedId(null); openForm({}) }}>Create staff account</Button>}
    />
    <AccountDrawer
      selected={selected}
      viewer={viewer}
      form={form}
      draft={draft}
      canEdit={!uncertain}
      onEdit={() => openForm(selected)}
      onClose={() => { setForm(null); setSelectedId(null) }}
      onSave={save}
      onFormCancel={() => setForm(null)}
    />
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
