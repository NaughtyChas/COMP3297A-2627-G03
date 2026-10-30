import { Button, Card, FieldError, Form, Input, Label, TextField } from '@heroui/react'
import { useEffect, useRef, useState } from 'react'

const fields = [
  ['name', 'Full name', 'text'], ['email', 'Company email', 'email'],
  ['birthday', 'Birthday', 'date'], ['staff_id', 'Staff ID', 'text'],
  ['department', 'Department', 'text'], ['year_joined', 'Year joined', 'number'],
  ['password', 'Initial password', 'password'],
]

export default function CreateAccountForm({ onCreate, onCancel }) {
  const [values, setValues] = useState({})
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)
  const lock = useRef(false)
  const feedback = useRef(null)
  useEffect(() => { if (error) feedback.current?.focus() }, [error])

  async function submit(event) {
    event.preventDefault()
    if (lock.current) return
    if (!event.currentTarget.checkValidity()) {
      event.currentTarget.querySelector(':invalid')?.focus()
      return
    }
    const blank = Object.fromEntries(fields.filter(([key]) => key !== 'password' && !values[key]?.trim()).map(([key]) => [key, ['This field is required.']]))
    if (Object.keys(blank).length) { setError({ message: 'Check the highlighted fields.', fields: blank }); return }
    lock.current = true
    setPending(true)
    setError(null)
    const payload = Object.fromEntries(fields.map(([key]) => [key, key === 'password' ? values[key] : values[key].trim()]))
    payload.year_joined = Number(payload.year_joined)
    try {
      await onCreate(payload)
      setValues({})
    } catch (failure) {
      const errors = {}
      if (failure.code === 'validation_error') {
        for (const [key] of fields) {
          const messages = failure.fields?.[key]
          const list = typeof messages === 'string' ? [messages] : messages
          if (Array.isArray(list)) {
            const strings = list.filter(value => typeof value === 'string' && value)
            if (strings.length) errors[key] = strings
          }
        }
      }
      setError({ message: Object.keys(errors).length ? 'Check the highlighted fields.' : 'Account creation could not be confirmed. Please check the account list before trying again.', fields: errors })
    } finally { lock.current = false; setPending(false) }
  }

  return <Card className="accounts-details-card accounts-create">
    <Card.Header><h2 id="create-account-title">Create staff account</h2><Card.Description>Enter all six personal details and an initial password.</Card.Description></Card.Header>
    <Card.Content>
      <Form noValidate validationBehavior="native" validationErrors={error?.fields} aria-labelledby="create-account-title" aria-busy={pending} onSubmit={submit} className="accounts-create-form">
        {error && <p role="alert" tabIndex={-1} ref={feedback}>{error.message}</p>}
        <div className="accounts-fields">
          {fields.map(([key, label, type]) => <TextField key={key} name={key} type={type} isRequired isDisabled={pending} value={values[key] || ''} onChange={value => { setValues(previous => ({ ...previous, [key]: value })); setError(null) }}>
            <Label>{label}</Label>
            <Input variant="secondary" autoComplete={key === 'password' ? 'new-password' : 'off'} min={key === 'year_joined' ? 1 : undefined} step={type === 'number' ? 1 : undefined} />
            <div className="accounts-field-feedback"><FieldError>{({ validationDetails, validationErrors }) =>
              key === 'year_joined' && (validationDetails.rangeUnderflow || validationDetails.stepMismatch)
                ? 'Enter a whole year greater than zero.'
                : validationErrors.join(' ')
            }</FieldError></div>
          </TextField>)}
        </div>
        <div className="accounts-create-actions">
          <Button type="submit" isDisabled={pending} isPending={pending}>{pending ? 'Creating…' : 'Create account'}</Button>
          <Button type="button" variant="secondary" isDisabled={pending} onPress={() => {
            if (Object.values(values).some(Boolean) && !window.confirm('Discard the entered account details?')) return
            onCancel()
          }}>Cancel</Button>
        </div>
        {pending && <p role="status">Creating account…</p>}
      </Form>
    </Card.Content>
  </Card>
}
