import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import SignInPage from './SignInPage'

function PreviewExample({ scenario }) {
  const [complete, setComplete] = useState(false)

  async function simulateSignIn() {
    setComplete(false)
    await new Promise(resolve => setTimeout(resolve, 1000))
    if (scenario === 'invalid') throw { code: 'invalid_credentials' }
    if (scenario === 'offline') throw new TypeError('Simulated network failure')
    if (scenario === 'throttled') throw { code: 'throttled' }
    if (scenario === 'fields') {
      throw { code: 'validation_error', fields: { email: ['Use your company email address.'] } }
    }
    setComplete(true)
  }

  return (
    <>
      <SignInPage onSignIn={simulateSignIn} />
      {complete && <p className="sign-in-preview-result" role="status">Preview submission completed.</p>}
    </>
  )
}

export default function SignInPreview() {
  const [params] = useSearchParams()
  const scenario = params.get('scenario') || 'ready'
  return (
    <div className="sign-in-preview">
      <aside className="sign-in-preview-tools">
        <p>Development preview · Simulated responses</p>
        <nav aria-label="Sign-in preview scenarios">
          <Link to="?scenario=ready">Success</Link>
          <Link to="?scenario=invalid">Wrong credentials</Link>
          <Link to="?scenario=offline">Network error</Link>
          <Link to="?scenario=throttled">Too many attempts</Link>
          <Link to="?scenario=fields">Field error</Link>
        </nav>
      </aside>
      <PreviewExample key={scenario} scenario={scenario} />
    </div>
  )
}
