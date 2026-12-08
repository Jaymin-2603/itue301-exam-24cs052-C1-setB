import { useState } from 'react'
import { Link } from 'react-router-dom'
import { requestApi } from '../api/client.js'

function SignUpPage() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(false)

  const handleChange = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
    setError('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      await requestApi('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          ...(form.phone ? { phone: form.phone } : {}),
          password: form.password,
        }),
      })
      setCreated(true)
    } catch (requestError) {
      setError(requestError.message || 'We couldn’t create your account. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="login-layout">
      <div className="login-story">
        <div className="story-kicker"><span /> GOOD HEALTH, LESS HASSLE</div>
        <h1>Care starts<br />with a hello.</h1>
        <p>Create your patient account to find a specialist and keep your visits in one place.</p>
        <div className="story-note">
          <div className="story-note-icon" aria-hidden="true">✳</div>
          <div><strong>Your care, at your pace</strong><span>Choose a visit that fits your day.</span></div>
        </div>
        <div className="story-orbit orbit-one" aria-hidden="true" />
        <div className="story-orbit orbit-two" aria-hidden="true" />
      </div>

      <div className="login-card">
        {created ? (
          <>
            <div className="section-kicker">ACCOUNT CREATED</div>
            <h2>You’re all set.</h2>
            <p className="form-intro">Your patient account is ready. Sign in to book your first visit.</p>
            <Link className="primary-button login-submit signup-signin-link" to="/">Go to sign in <span aria-hidden="true">↗</span></Link>
          </>
        ) : (
          <>
            <div className="section-kicker">JOIN MEDISLOT</div>
            <h2>Create your account</h2>
            <p className="form-intro">A few details are all you need to get started.</p>
            <form onSubmit={handleSubmit} className="form-stack">
              <label className="field-label" htmlFor="signup-name">Full name</label>
              <input
                id="signup-name"
                name="name"
                type="text"
                autoComplete="name"
                placeholder="Your name"
                value={form.name}
                onChange={handleChange}
                required
              />

              <label className="field-label" htmlFor="signup-email">Email address</label>
              <input
                id="signup-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={handleChange}
                required
              />

              <label className="field-label" htmlFor="signup-phone">Phone number <span className="field-hint">Optional</span></label>
              <input
                id="signup-phone"
                name="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                pattern="[0-9]{10}"
                maxLength={10}
                placeholder="10 digits"
                value={form.phone}
                onChange={handleChange}
              />

              <label className="field-label" htmlFor="signup-password">Password</label>
              <input
                id="signup-password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                placeholder="At least 8 characters"
                value={form.password}
                onChange={handleChange}
                required
              />

              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="primary-button login-submit" type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Creating account…' : 'Create account'}
                <span aria-hidden="true">↗</span>
              </button>
            </form>
            <p className="login-footnote">Already have an account? <Link to="/">Sign in</Link></p>
          </>
        )}
      </div>
    </section>
  )
}

export default SignUpPage
