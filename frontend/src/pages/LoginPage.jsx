import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { requestApi, unwrapData } from '../api/client.js'
import { useAuth } from '../context/useAuth.js'

function LoginPage() {
  const [credentials, setCredentials] = useState({ email: '', password: '' })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const { login, token } = useAuth()
  const navigate = useNavigate()

  if (token) {
    return <div className="redirect-message">You’re signed in. Choose a page from the menu above.</div>
  }

  const handleChange = (event) => {
    setCredentials((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      const response = unwrapData(
        await requestApi('/api/v1/auth/login', {
          method: 'POST',
          body: JSON.stringify(credentials),
        }),
      )
      const session = response?.data ?? response
      if (!session?.token || !session?.user) {
        throw new Error('The clinic service returned an incomplete sign-in response.')
      }
      login({ ...session, role: session.role ?? session.user.role })
      navigate((session.role ?? session.user.role) === 'doctor' ? '/doctor' : '/book')
    } catch (requestError) {
      setError(requestError.message || 'Sign-in failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="login-layout">
      <div className="login-story">
        <div className="story-kicker"><span /> GOOD HEALTH, LESS HASSLE</div>
        <h1>Your next step<br />to feeling better.</h1>
        <p>Book the right specialist, find a time that fits, and keep your care in one calm place.</p>
        <div className="story-note">
          <div className="story-note-icon" aria-hidden="true">✳</div>
          <div><strong>Care that fits your day</strong><span>Appointments, all in one place.</span></div>
        </div>
        <div className="story-orbit orbit-one" aria-hidden="true" />
        <div className="story-orbit orbit-two" aria-hidden="true" />
      </div>

      <div className="login-card">
        <div className="section-kicker">WELCOME TO MEDISLOT</div>
        <h2>Good to see you</h2>
        <p className="form-intro">Sign in to manage your appointments.</p>
        <form onSubmit={handleSubmit} className="form-stack">
          <label className="field-label" htmlFor="email">Email address</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={credentials.email}
            onChange={handleChange}
            required
          />

          <div className="field-heading">
            <label className="field-label" htmlFor="password">Password</label>
            <span className="field-hint">Use your clinic account</span>
          </div>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={credentials.password}
            onChange={handleChange}
            required
          />

          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-button login-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
            <span aria-hidden="true">↗</span>
          </button>
        </form>
        <p className="login-footnote">New to MediSlot? <Link to="/signup">Create an account</Link></p>
      </div>
    </section>
  )
}

export default LoginPage
