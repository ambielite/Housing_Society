import { useState } from 'react'
import { Eye, EyeOff, Home, LockKeyhole, Mail } from 'lucide-react'
import { signInResident } from '../lib/residentAuth.js'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function ResidentLogin() {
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
    if (!password) nextErrors.password = 'Password is required.'
    setErrors(nextErrors)
    setNotice('')
    if (Object.keys(nextErrors).length) return

    setSubmitting(true)
    try {
      await signInResident(normalizedEmail, password)
      window.location.hash = '#resident-dashboard'
    } catch (error) {
      setNotice(error.message || 'Sign-in failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="admin-login-page">
      <section className="admin-login-card" aria-labelledby="resident-login-title">
        <span className="admin-login-icon"><Home size={25} /></span>
        <span className="feature-eyebrow">ShubhaNivas Resident Portal</span>
        <h1 id="resident-login-title">Resident login</h1>
        <p className="admin-login-intro">Sign in with the email and password provided by your administrator.</p>

        <form className="admin-login-form" noValidate onSubmit={handleSubmit}>
          <label htmlFor="resident-email">Email address</label>
          <div className={`admin-login-input${errors.email ? ' has-error' : ''}`}>
            <Mail size={18} aria-hidden="true" />
            <input id="resident-email" type="email" autoComplete="username" placeholder="resident@example.com" value={email} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'resident-email-error' : undefined} onChange={(event) => { setEmail(event.target.value); setErrors((current) => ({ ...current, email: '' })); setNotice('') }} />
          </div>
          {errors.email && <p className="admin-login-error" id="resident-email-error" role="alert">{errors.email}</p>}

          <label htmlFor="resident-password">Password</label>
          <div className={`admin-login-input${errors.password ? ' has-error' : ''}`}>
            <LockKeyhole size={18} aria-hidden="true" />
            <input id="resident-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={password} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'resident-password-error' : undefined} onChange={(event) => { setPassword(event.target.value); setErrors((current) => ({ ...current, password: '' })); setNotice('') }} />
            <button type="button" className="admin-password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button>
          </div>
          {errors.password && <p className="admin-login-error" id="resident-password-error" role="alert">{errors.password}</p>}

          {notice && <p className="admin-login-notice admin-login-notice--error" role="alert">{notice}</p>}
          <button className="button button-gold admin-login-submit" type="submit" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </section>
    </main>
  )
}
