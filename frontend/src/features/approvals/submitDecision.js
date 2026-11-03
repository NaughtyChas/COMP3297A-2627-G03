import { apiRequest } from '../../api/client'

export async function submitDecision({ id, days }, decision, comment = '', request = apiRequest) {
  if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(days) || days < 1) {
    throw new Error('Refresh the queue before deciding on this application.')
  }
  if (decision !== 'APPROVED' && decision !== 'REJECTED') {
    throw new Error('Choose Approve or Reject.')
  }

  const trimmedComment = comment.trim()
  if (trimmedComment.length > 1000) {
    throw new Error('Enter a comment of 1000 characters or fewer.')
  }
  if (days > 4 && !trimmedComment) {
    throw new Error('Enter a comment for leave longer than 4 days.')
  }

  return request(`/leave-applications/${id}/decision/`, {
    method: 'POST',
    body: { decision, comment: trimmedComment },
  })
}
