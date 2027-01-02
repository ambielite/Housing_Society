import { useState } from 'react'
import { Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react'
import { signInAdmin } from '../lib/adminAuth.js'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function AdminLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState({})
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    const nextErrors = {}
    const normalizedEmail = email.trim()

    if (!normalizedEmail) nextErrors.email = 'Email address is required.'
    else if (!emailPattern.test(normalizedEmail)) nextErrors.email = 'Enter a valid email address.'

    if (!password.trim()) nextErrors.password = 'Password is required.'

    setErrors(nextErrors)
    setNotice('')
    if (Object.keys(nextErrors).length) return

    setSubmitting(true)
    try {
      await signInAdmin(normalizedEmail, password)
      window.location.hash = '#admin-dashboard'
    } catch (error) {
      setNotice(error.message || 'Sign-in failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="admin-login-page">
      <section className="admin-login-card" aria-labelledby="admin-login-title">
        <span className="admin-login-icon"><LockKeyhole size={25} /></span>
        <span className="feature-eyebrow">ShubhaNivas Admin</span>
        <h1 id="admin-login-title">Admin login</h1>
        <p className="admin-login-intro">Sign in to manage website content and enquiries.</p>

        <form className="admin-login-form" noValidate onSubmit={handleSubmit}>
          <label htmlFor="admin-email">Email address</label>
          <div className={`admin-login-input${errors.email ? ' has-error' : ''}`}>
            <Mail size={18} aria-hidden="true" />
            <input
              id="admin-email"
              type="email"
              autoComplete="username"
              placeholder="admin@example.com"
              value={email}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'admin-email-error' : undefined}
              onChange={(event) => { setEmail(event.target.value); setErrors((current) => ({ ...current, email: '' })); setNotice('') }}
            />
          </div>
          {errors.email && <p className="admin-login-error" id="admin-email-error" role="alert">{errors.email}</p>}

          <label htmlFor="admin-password">Password</label>
          <div className={`admin-login-input${errors.password ? ' has-error' : ''}`}>
            <LockKeyhole size={18} aria-hidden="true" />
            <input
              id="admin-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'admin-password-error' : undefined}
              onChange={(event) => { setPassword(event.target.value); setErrors((current) => ({ ...current, password: '' })); setNotice('') }}
            />
            <button
              type="button"
              className="admin-password-toggle"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
          {errors.password && <p className="admin-login-error" id="admin-password-error" role="alert">{errors.password}</p>}

          {notice && <p className="admin-login-notice admin-login-notice--error" role="alert">{notice}</p>}
          <button className="button button-gold admin-login-submit" type="submit" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </section>
    </main>
  )
}
