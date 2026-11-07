import { Button, Card, FieldError, Form, Input, Label, TextField } from '@heroui/react'
import { useEffect, useRef, useState } from 'react'

import { getSignInError } from './signInErrors'
import './sign-in.css'

/** The shared session supplies onSignIn; this component owns only form state. */
export default function SignInPage({ onSignIn, notice }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState(null)
  const inFlight = useRef(false)
  const errorRef = useRef(null)

  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])

  async function handleSubmit(event) {
    event.preventDefault()
    if (inFlight.current) return
    const form = event.currentTarget
    if (!form.checkValidity()) {
      form.querySelector(':invalid')?.focus()
      return
    }
    inFlight.current = true
    setIsPending(true)
    setError(null)
    try {
      // Preserve password characters exactly. Do not persist credentials.
      await onSignIn({ email: email.trim(), password })
      setPassword('')
      setShowPassword(false)
    } catch (failure) {
      setError(getSignInError(failure))
    } finally {
      inFlight.current = false
      setIsPending(false)
    }
  }

  return (
    <main className="sign-in-page">
      <div className="sign-in-container">
        <header className="sign-in-brand">
          <span aria-hidden="true">LF</span>
          <div><p>LeaveFlowSE</p><p>WorkSmartSE</p></div>
        </header>
        <Card className="sign-in-card">
          <Card.Header>
            <h1 id="sign-in-title">Sign in</h1>
            <Card.Description>Use your company email and password.</Card.Description>
          </Card.Header>
          <Card.Content>
            {notice && <p className="session-notice" role="status">{notice}</p>}
            <Form
              className="sign-in-form"
              aria-labelledby="sign-in-title"
              aria-busy={isPending}
              noValidate
              validationBehavior="native"
              validationErrors={error?.fields}
              onSubmit={handleSubmit}
            >
              {error && (
                <p className="sign-in-error" ref={errorRef} tabIndex={-1} role="alert">
                  {error.message}
                </p>
              )}
              <TextField
                name="email"
                type="email"
                isRequired
                isDisabled={isPending}
                value={email}
                onChange={value => { setEmail(value); setError(null) }}
              >
                <Label>Company email</Label>
                <Input autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} variant="secondary" />
                <div className="sign-in-field-feedback">
                  <FieldError>{({ validationDetails, validationErrors }) => {
                    if (validationDetails.valueMissing) return 'Enter your company email.'
                    if (validationDetails.typeMismatch) return 'Enter a valid email address.'
                    return validationErrors.join(' ')
                  }}</FieldError>
                </div>
              </TextField>
              <TextField
                name="password"
                type={showPassword ? 'text' : 'password'}
                isRequired
                isDisabled={isPending}
                value={password}
                onChange={value => { setPassword(value); setError(null) }}
              >
                <Label>Password</Label>
                <div className="sign-in-password">
                  <Input autoComplete="current-password" variant="secondary" />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    isDisabled={isPending}
                    onPress={() => setShowPassword(value => !value)}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </Button>
                </div>
                <div className="sign-in-field-feedback">
                  <FieldError>{({ validationDetails, validationErrors }) =>
                    validationDetails.valueMissing ? 'Enter your password.' : validationErrors.join(' ')
                  }</FieldError>
                </div>
              </TextField>
              <Button className="sign-in-submit" type="submit" fullWidth isDisabled={isPending} isPending={isPending}>
                {isPending ? 'Signing in…' : 'Sign in'}
              </Button>
              {isPending && <p className="sign-in-progress" role="status">Signing in…</p>}
            </Form>
          </Card.Content>
          <Card.Footer>
            <p className="sign-in-help">For account access, contact your approver.</p>
          </Card.Footer>
        </Card>
      </div>
    </main>
  )
}
