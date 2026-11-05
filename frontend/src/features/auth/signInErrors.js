/** Map API error codes to useful feedback without exposing raw exception text. */
export function getSignInError(error) {
  const messages = {
    invalid_credentials: 'The email or password is incorrect.',
    throttled: 'Too many attempts. Please wait before trying again.',
    csrf_failed: 'Please refresh the page and try again.',
  }
  const fields = {}
  if (error?.code === 'validation_error') {
    for (const name of ['email', 'password']) {
      const value = error.fields?.[name]
      const messages = typeof value === 'string' ? [value] : value
      if (Array.isArray(messages)) {
        const valid = messages.filter(message => typeof message === 'string' && message.length > 0)
        if (valid.length) fields[name] = valid
      }
    }
    return {
      message: Object.keys(fields).length
        ? 'Check the highlighted fields and try again.'
        : 'Please check your details and try again.',
      fields,
    }
  }
  return {
    message: Object.hasOwn(messages, error?.code)
      ? messages[error.code]
      : 'Unable to sign in. Please try again.',
    fields,
  }
}
