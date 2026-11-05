import { Button, Card, Checkbox, FieldError, Form, Input, Label, TextField } from '@heroui/react'
import { useEffect, useRef, useState } from 'react'
import { accountDateLimits } from './dateLimits'

const fields = [
  ['name', 'Full name', 'text'], ['email', 'Company email', 'email'],
  ['birthday', 'Birthday', 'date'], ['staff_id', 'Staff ID', 'text'],
  ['department', 'Department', 'text'], ['year_joined', 'Year joined', 'number'],
  ['password', 'Initial password', 'password'],
]

export default function CreateAccountForm({ onCreate, onCancel, account }) {
  const editing = Boolean(account)
  const { minYear, maxYear, maxBirthday } = accountDateLimits()
  const [values, setValues] = useState(() => Object.fromEntries(fields.filter(([key]) => key !== 'password').map(([key]) => [key, account?.[key] == null ? '' : String(account[key])])))
  const [changePassword, setChangePassword] = useState(false)
  const visibleFields = fields.filter(([key]) => key !== 'password' || !editing || changePassword)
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
    const payload = Object.fromEntries(visibleFields.map(([key]) => [key, key === 'password' ? values[key] : values[key].trim()]))
    payload.year_joined = Number(payload.year_joined)
    if (editing) for (const key of Object.keys(payload)) {
      if (key !== 'password' && payload[key] === account[key]) delete payload[key]
    }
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
      setError({ message: Object.keys(errors).length ? 'Check the highlighted fields.' : 'Saving could not be confirmed. Please check the account list before trying again.', fields: errors })
    } finally { lock.current = false; setPending(false) }
  }

  return <Card className="accounts-details-card accounts-create">
    <Card.Header><h2 id="create-account-title">{editing ? `Edit account: ${account.name}` : 'Create staff account'}</h2><Card.Description>{editing ? 'Update personal details. Password stays unchanged unless you choose to change it.' : 'Enter all six personal details and an initial password.'}</Card.Description></Card.Header>
    <Card.Content>
      <Form noValidate validationBehavior="native" validationErrors={error?.fields} aria-labelledby="create-account-title" aria-busy={pending} onSubmit={submit} className="accounts-create-form">
        {error && <p role="alert" tabIndex={-1} ref={feedback}>{error.message}</p>}
        <div className="accounts-fields">
          {visibleFields.map(([key, label, type]) => <TextField key={key} name={key} type={type} isRequired isDisabled={pending} value={values[key] || ''} onChange={value => { setValues(previous => ({ ...previous, [key]: value })); setError(null) }}>
            <Label>{editing && key === 'password' ? 'New password' : label}</Label>
            <Input autoComplete={key === 'password' ? 'new-password' : 'off'} min={key === 'year_joined' ? minYear : undefined} max={key === 'year_joined' ? maxYear : key === 'birthday' ? maxBirthday : undefined} step={type === 'number' ? 1 : undefined} />
            <div className="accounts-field-feedback"><FieldError>{({ validationDetails, validationErrors }) =>
              key === 'year_joined' && (validationDetails.rangeUnderflow || validationDetails.rangeOverflow || validationDetails.stepMismatch)
                ? `Enter a whole year between ${minYear} and ${maxYear}.`
                : key === 'birthday' && validationDetails.rangeOverflow
                  ? 'Birthday must be before today.'
                : validationErrors.join(' ')
            }</FieldError></div>
          </TextField>)}
        </div>
        {editing && <Checkbox isSelected={changePassword} isDisabled={pending} onChange={checked => {
          setChangePassword(checked)
          setValues(previous => ({ ...previous, password: '' }))
          setError(null)
        }}>
          <Checkbox.Content>
            <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
            <Label>Change password</Label>
          </Checkbox.Content>
        </Checkbox>}
        <div className="accounts-create-actions">
          <Button type="submit" isDisabled={pending} isPending={pending}>{pending ? 'Saving…' : editing ? 'Save changes' : 'Create account'}</Button>
          <Button type="button" variant="secondary" isDisabled={pending} onPress={() => {
            const dirty = fields.some(([key]) => key === 'password' ? Boolean(values.password) : (values[key] || '') !== (account?.[key] == null ? '' : String(account[key])))
            if (dirty && !window.confirm('Discard the entered account details?')) return
            onCancel()
          }}>Cancel</Button>
        </div>
        {pending && <p role="status">Saving account…</p>}
      </Form>
    </Card.Content>
  </Card>
}
