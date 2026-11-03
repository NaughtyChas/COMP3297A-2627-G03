import { queryKeys } from '../../api/query'

const sameKey = (a, b) => a.length === b.length && a.every((part, index) => part === b[index])

/** Preserve only public readiness and the single current-user bootstrap. */
export function clearPrivateData(client) {
  const predicate = query => !sameKey(query.queryKey, queryKeys.health)
    && !sameKey(query.queryKey, queryKeys.currentUser)
  void client.cancelQueries({ predicate })
  client.removeQueries({ predicate })
  client.getMutationCache().clear()
}
