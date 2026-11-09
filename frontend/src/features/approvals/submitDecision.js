import { apiRequest } from '../../api/client'

export class DecisionInputError extends Error {
  constructor(message) {
    super(message)
    this.name = 'DecisionInputError'
    this.status = 400
    this.code = 'validation_error'
    this.fields = {}
  }
}

export async function submitDecision({ id, days, updated_at: reviewedUpdatedAt }, decision, comment = '', request = apiRequest) {
  if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(days) || days < 1 || !reviewedUpdatedAt) {
    throw new DecisionInputError('Refresh the queue before deciding on this application.')
  }
  if (decision !== 'APPROVED' && decision !== 'REJECTED') {
    throw new DecisionInputError('Choose Approve or Reject.')
  }

  const trimmedComment = comment.trim()
  if (trimmedComment.length > 1000) {
    throw new DecisionInputError('Enter a comment of 1000 characters or fewer.')
  }
  if (days > 4 && !trimmedComment) {
    throw new DecisionInputError('Enter a comment for leave longer than 4 days.')
  }

  return request(`/leave-applications/${id}/decision/`, {
    method: 'POST',
    body: { decision, comment: trimmedComment, reviewed_updated_at: reviewedUpdatedAt },
  })
}
