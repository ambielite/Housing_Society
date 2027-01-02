import { useEffect, useState } from 'react'
import { Apple, ChevronDown, Mail, Menu, Phone, Play, Smartphone, X } from 'lucide-react'
import { goToDemo } from '../lib/demoNavigation.js'

const societyLoginUrl = `${import.meta.env.VITE_FRONTEND_URL || 'http://localhost:5173'}/login`

const socialLinks = [
  { label: 'Facebook', mark: 'f' },
  { label: 'Instagram', mark: '◎' },
  { label: 'LinkedIn', mark: 'in' },
  { label: 'YouTube', mark: '▶' },
]

function SocialIcon({ name }) {
  if (name === 'facebook') return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 0C5.372 0 0 5.372 0 12c0 5.99 4.388 10.955 10.125 11.854v-8.385h-3.05V12h3.05V9.356c0-3.01 1.792-4.68 4.533-4.68 1.312 0 2.686.236 2.686.236v2.953h-1.513c-1.49 0-1.956.925-1.956 1.868V12h3.328l-.532 3.469h-2.796v8.385C19.612 22.955 24 17.99 24 12c0-6.628-5.372-12-12-12Z" /></svg>
  if (name === 'instagram') return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
  if (name === 'linkedin') return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.35V9h3.414v1.561h.049c.476-.9 1.637-1.85 3.37-1.85 3.602 0 4.267 2.37 4.267 5.455v6.286ZM5.337 7.433a2.062 2.062 0 1 1 0-4.124 2.062 2.062 0 0 1 0 4.124ZM3.56 9h3.554v11.452H3.56V9Zm18.66-9H1.77C.792 0 0 .774 0 1.73v20.54C0 23.226.792 24 1.77 24h20.45C23.2 24 24 23.226 24 22.27V1.73C24 .774 23.2 0 22.22 0Z" /></svg>
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8ZM9.6 15.6V8.4L15.8 12l-6.2 3.6Z" /></svg>
}

function selectFeatureGroup(group) {
  window.sessionStorage.setItem('selected-feature-group', group)
  window.dispatchEvent(new CustomEvent('select-feature-group', { detail: group }))
  if (window.location.hash !== '#feature-needs-title') window.location.hash = '#feature-needs-title'
}

export default function ShubhanivasLayout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [openDropdown, setOpenDropdown] = useState(null)

  useEffect(() => {
    if (!openDropdown) return undefined
    const closeOnOutsideClick = (event) => {
      if (!(event.target instanceof Element) || !event.target.closest('.nav-dropdown')) setOpenDropdown(null)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpenDropdown(null)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [openDropdown])

  const handleFeatureSelection = (group) => {
    selectFeatureGroup(group)
    setMobileOpen(false)
    setOpenDropdown(null)
  }

  return (
    <div className="website-shell">
       <header className="site-header">
        <nav className="nav-inner page-width" aria-label="Main navigation">
          <a className="brand" href="#home" aria-label="ShubhaNivas home">
            <img src="/images/branding/logo.png" alt="" />
            <span><b>ShubhaNivas</b><small>Society Management</small></span>
          </a>
          <button className="mobile-menu-button" aria-label={mobileOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}>
            {mobileOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
          <div className={`nav-panel${mobileOpen ? ' is-open' : ''}`}>
            <div className="nav-links">
              <div className={`nav-dropdown${openDropdown === 'about' ? ' is-open' : ''}`}>
                <button className="dropdown-trigger" type="button" aria-haspopup="true" aria-expanded={openDropdown === 'about'} onClick={() => setOpenDropdown(openDropdown === 'about' ? null : 'about')}>About us <ChevronDown size={14} fill="currentColor" /></button>
                <div className="nav-submenu"><a href="#about" onClick={() => { setOpenDropdown(null); setMobileOpen(false) }}>Our story</a><a href="#blog" onClick={() => { setOpenDropdown(null); setMobileOpen(false) }}>Blog</a><a href="#privacy-policy" onClick={() => { setOpenDropdown(null); setMobileOpen(false) }}>Privacy Policy</a></div>
              </div>
              <div className={`nav-dropdown${openDropdown === 'features' ? ' is-open' : ''}`}>
                <button className="dropdown-trigger" type="button" aria-haspopup="true" aria-expanded={openDropdown === 'features'} onClick={() => setOpenDropdown(openDropdown === 'features' ? null : 'features')}>Features <ChevronDown size={14} fill="currentColor" /></button>
                <div className="nav-submenu"><button type="button" onClick={() => handleFeatureSelection('residents')}>Residents</button><button type="button" onClick={() => handleFeatureSelection('management')}>Management</button><button type="button" onClick={() => handleFeatureSelection('security')}>Security guard</button></div>
              </div>
              <a href="#pricing" onClick={(event) => event.preventDefault()}>Pricing</a>
            </div>
            <div className="nav-actions">
              <a className="phone-link" href="tel:+910000000000"><span><Phone size={15} fill="currentColor" /></span><b>+91 00000 00000</b></a>
              <a className="button button-outline" href="#admin-login" onClick={() => setMobileOpen(false)}>Admin login</a>
              <a className="button button-outline" href="#resident-login" onClick={() => setMobileOpen(false)}>Resident login</a>
              <a className="button button-outline" href={societyLoginUrl} onClick={() => setMobileOpen(false)}>Society login</a>
              <a className="button button-gold nav-enrol" href="#demo" onClick={(event) => { event.preventDefault(); setMobileOpen(false); goToDemo() }}>Enroll Your Society</a>
            </div>
          </div>
        </nav>
      </header>
      {children}
      <footer className="site-footer">
        <div className="footer-inner page-width">
          <div className="footer-brand-column">
            <a className="footer-brand" href="#home">
              <img src="/images/branding/logo.png" alt="" />
              <span><b>ShubhaNivas</b><small>Society Management</small></span>
            </a>
            <p>Visitor, society and accounting management for modern communities.</p>
            <div className="social-links" aria-label="Social media">
              {socialLinks.map(({ label }) => <a key={label} href={`#${label.toLowerCase()}`} aria-label={label} onClick={(event) => event.preventDefault()}><SocialIcon name={label.toLowerCase()} /></a>)}
            </div>
          </div>
          <div className="footer-link-column">
            <h2>Features</h2>
            <button type="button" onClick={() => handleFeatureSelection('residents')}>Resident</button>
            <button type="button" onClick={() => handleFeatureSelection('management')}>Management</button>
            <button type="button" onClick={() => handleFeatureSelection('security')}>Security guard</button>
          </div>
          <div className="footer-link-column">
            <h2>Company</h2>
            <a href="#about">About us</a>
            <a href="#blog">Blog</a>
            <a href="#demo" onClick={(event) => { event.preventDefault(); goToDemo() }}>Contact</a>
          </div>
          <div className="footer-link-column">
            <h2>Legal</h2>
            <a href="#privacy-policy">Privacy policy</a>
            <a href="#terms-of-use">Terms of use</a>
          </div>
          <div className="footer-contact-column">
            <h2>Contact us</h2>
            <a href="mailto:hello@shubhanivas.com"><Mail size={16} />hello@shubhanivas.com</a>
            <a href="tel:+919000000000"><Phone size={16} />+91 90000 00000</a>
          </div>
          <div className="footer-app-column">
            <h2>Get the mobile app</h2>
            <div className="footer-app-badges" aria-label="Mobile app availability">
              <div className="footer-app-badge"><Play size={22} fill="currentColor" /><span><small>GET IT ON</small><b>Google Play</b></span></div>
              <div className="footer-app-badge"><Apple size={22} /><span><small>Download on the</small><b>App Store</b></span></div>
              
            </div>
          </div>
          <div className="footer-bottom"><span>© 2026 ShubhaNivas.</span></div>
        </div>
      </footer>
    </div>
  )
}
