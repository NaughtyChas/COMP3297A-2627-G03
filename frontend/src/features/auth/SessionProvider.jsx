import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '../../api/query'
import { appPaths } from '../../app/routes'
import { sessionApi, validateCurrentUser } from './sessionApi'
import { clearPrivateData } from './sessionCache'

const SessionContext = createContext(null)
const signOutUnconfirmed = 'Sign-out could not be confirmed. Your session will be checked again.'

/** One source of current-user data for the shell and every protected screen. */
export default function SessionProvider({ children, api = sessionApi, paths = appPaths }) {
  const client = useQueryClient()
  const [notice, setNotice] = useState('')
  const [action, setAction] = useState(null)
  const actionLock = useRef(false)

  const session = useQuery({
    queryKey: queryKeys.currentUser,
    enabled: !action,
    staleTime: Infinity,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    queryFn: async ({ signal }) => {
      const previous = client.getQueryData(queryKeys.currentUser)
      try {
        const user = validateCurrentUser(await api.currentUser({ signal }))
        if (signal.aborted) throw new DOMException('Request cancelled.', 'AbortError')
        if (previous && (previous.id !== user.id || previous.role !== user.role)) {
          api.reset()
          clearPrivateData(client)
        }
        return user
      } catch (error) {
        if (signal.aborted) throw error
        if (error.code !== 'not_authenticated') throw error
        api.reset()
        clearPrivateData(client)
        if (previous) setNotice('Your session has ended. Please sign in again.')
        else setNotice(value => value === signOutUnconfirmed ? '' : value)
        return null
      }
    },
  })

  useEffect(() => api.subscribeExpired(() => {
    api.reset()
    void client.cancelQueries()
    clearPrivateData(client)
    client.setQueryData(queryKeys.currentUser, null)
    setNotice('Your session has ended. Please sign in again.')
  }), [api, client])

  const login = useMutation({
    mutationFn: api.signIn,
    gcTime: 0,
  })
  const logout = useMutation({
    mutationFn: api.signOut,
    gcTime: 0,
  })

  async function beginAction(kind) {
    actionLock.current = true
    setAction(kind)
    setNotice('')
    await client.cancelQueries()
    api.reset()
    clearPrivateData(client)
    client.setQueryData(queryKeys.currentUser, null)
  }

  async function signIn(credentials) {
    if (actionLock.current) return
    await beginAction('sign-in')
    try {
      const user = validateCurrentUser(await login.mutateAsync(credentials))
      api.reset() // Login rotates the CSRF secret.
      client.setQueryData(queryKeys.currentUser, user)
    } catch (error) {
      // The server may have accepted a write even when its response was lost.
      // Recheck identity before allowing another attempt; never replay the write.
      if (!['invalid_credentials', 'validation_error', 'csrf_failed', 'throttled'].includes(error.code)) {
        api.reset()
        await client.invalidateQueries({ queryKey: queryKeys.currentUser })
      }
      throw error
    } finally {
      login.reset() // Do not retain submitted passwords in the mutation cache.
      actionLock.current = false
      setAction(null)
    }
  }

  async function signOut() {
    if (actionLock.current) return
    await beginAction('sign-out')
    try {
      await logout.mutateAsync()
      api.reset()
      client.setQueryData(queryKeys.currentUser, null)
    } catch {
      api.reset()
      setNotice(signOutUnconfirmed)
      await client.invalidateQueries({ queryKey: queryKeys.currentUser })
    } finally {
      logout.reset()
      actionLock.current = false
      setAction(null)
    }
  }

  return (
    <SessionContext.Provider value={{
      // After a failed recheck this is still the last confirmed user, so pages
      // keep their state. AuthenticatedLayout hides them until a retry succeeds.
      user: session.data,
      isChecking: session.isFetching || (session.isPending && !action),
      error: session.error,
      notice,
      isSigningOut: action === 'sign-out',
      retry: () => session.refetch(),
      signIn,
      signOut,
      paths,
    }}>
      {children}
    </SessionContext.Provider>
  )
}

export function useSession() {
  const session = useContext(SessionContext)
  if (!session) throw new Error('Use session screens inside SessionProvider.')
  return session
}
