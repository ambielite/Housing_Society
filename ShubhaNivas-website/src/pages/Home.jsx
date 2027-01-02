import { ArrowRight, Bell, CreditCard, Shield } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createWebsiteEnquiry } from '../lib/websiteContentApi.js'

const services = [
  'Home Care', 'Classifieds', 'Staff attendance', 'SOS alerts', 'Notices & polls',
  'Reports', 'Visitor management', 'Accounts & billing', 'Helpdesk', 'Home Care',
]

const featureGroups = {
  residents: {
    label: 'Residents',
    cards: [
      ['🚪', 'Visitor pre-approval', 'Approve or pre-authorise guests from your phone.'],
      ['💳', 'Pay dues online', 'Maintenance and utility bills with instant receipts.'],
      ['🎫', 'Raise complaints', 'Report issues and follow them to resolution.'],
      ['🛠️', 'Home Care services', 'Book vetted providers and rate them.'],
      ['📣', 'Notices and polls', 'Stay informed and vote on society matters.'],
      ['🏷️', 'Classifieds', 'Buy, sell and rent within your community.'],
      ['📅', 'Amenities Booking', 'Browse community amenities and reserve available time slots.'],
      ['👤', 'Resident Profile', 'View and manage your household and personal details.'],
    ],
  },
  management: {
    label: 'Management',
    cards: [
      ['👥', 'User Management', 'Manage administrator accounts, roles and access permissions.'],
      ['📣', 'Advertisement Management', 'Create and manage community advertisements and promotions.'],
      ['📒', 'Accounts and billing', 'Bookkeeping, assets and bank accounts in one place.'],
      ['🧾', 'Maintenance and utility bills', 'Automatic invoices and receipts.'],
      ['👥', 'Resident directory', 'Flats, owners, tenants and roles.'],
      ['🎧', 'Helpdesk', 'Assign and track tickets with SLAs.'],
      ['📢', 'Communication', 'Broadcast notices by app, SMS or email.'],
      ['📊', 'Reports and exports', 'Collections, expenses and audit-ready exports.'],
    ],
  },
  security: {
    label: 'Security and staff',
    cards: [
      ['🛡️', 'Gate entry logs', 'Every visitor and vehicle recorded.'],
      ['✅', 'Visitor check-in', 'Verify guests against resident approvals.'],
      ['🧹', 'Staff attendance', 'Track domestic help and society staff.'],
      ['📦', 'Delivery management', 'Handle parcels and delivery partners.'],
      ['🚗', 'Vehicle tracking', 'Registered and visitor vehicle records.'],
      ['🚨', 'Emergency alerts', 'Instant SOS to guards and committee.'],
    ],
  },
}

const faqs = [
  ['What is ShubhaNivas?', 'A society management platform for visitors, accounts, helpdesk and community services, with apps for residents, committees and guards.'],
  ['How can I get ShubhaNivas in my society?', 'Enrol your society using the form and our team will schedule a demo. This answer is placeholder text.'],
  ['How long does set-up take?', 'Timelines will be confirmed at launch. Placeholder answer.'],
  ['How easy is it for residents and guards to adopt?', 'The apps are designed to be simple, with guided onboarding. Placeholder answer.'],
  ['What support is offered?', 'Support channels and hours will be published before launch.'],
  ['Can it handle automated billing and payment tracking?', 'Planned: automatic invoices, reminders, receipts and dues tracking.'],
  ['Is the app compatible with all smartphones?', 'Android and iPhone apps are planned. Details will be confirmed.'],
]

function DemoForm() {
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function submitDemo(event) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const name = String(formData.get('name') || '').trim()
    const phone = String(formData.get('phone') || '').trim()
    const society = String(formData.get('society') || '').trim()
    const city = String(formData.get('city') || '').trim()
    const reason = String(formData.get('reason') || '').trim()
    const message = String(formData.get('message') || '').trim()

    setSubmitting(true)
    setError('')
    try {
      await createWebsiteEnquiry({
      name,
      phone,
      society,
      city,
      reason,
      message,
      })
      setSubmitted(true)
      form.reset()
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="demo-form" onSubmit={submitDemo}>
      <div className="form-row">
        <label>Name<input name="name" autoComplete="name" required /></label>
        <label>Phone number<div className="phone-input"><span>IN +91</span><input name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="Enter phone no." pattern="[0-9]{10}" minLength={10} maxLength={10} onInput={(event) => { event.currentTarget.value = event.currentTarget.value.replace(/\D/g, '').slice(0, 10) }} title="Enter exactly 10 digits." required /></div></label>
      </div>
      <div className="form-row">
        <label>Society name<input name="society" autoComplete="organization" placeholder="Enter society name" required /></label>
        <label>City<input name="city" autoComplete="address-level2" placeholder="Enter city" required /></label>
      </div>
      <label className="demo-message-label">Message<textarea name="message" rows="3" maxLength="1000" placeholder="Tell us about your society or demo requirements" required /></label>
      <div className="form-row form-bottom">
        <label>Reason<select name="reason" defaultValue="" required><option value="" disabled>Select reason</option><option>Visitor management</option><option>Accounts & billing</option><option>Home Care</option><option>Other</option></select></label>
        <button className="button button-gold" type="submit" disabled={submitting}>{submitting ? 'Submitting…' : <>Enrol your society <ArrowRight size={18} /></>}</button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {submitted && <p className="form-feedback" role="status">Thank you! Your demo request has been submitted. Our team will contact you.</p>}
    </form>
  )
}

export default function Home() {
  const [openFaq, setOpenFaq] = useState(null)
  const [activeFeatureGroup, setActiveFeatureGroup] = useState(() => {
    const savedGroup = window.sessionStorage.getItem('selected-feature-group')
    if (savedGroup && Object.hasOwn(featureGroups, savedGroup)) {
      window.sessionStorage.removeItem('selected-feature-group')
      return savedGroup
    }
    return 'residents'
  })

  useEffect(() => {
    function handleFeatureGroupSelection(event) {
      const group = event.detail
      if (!Object.hasOwn(featureGroups, group)) return
      window.sessionStorage.removeItem('selected-feature-group')
      setActiveFeatureGroup(group)
      document.getElementById('feature-needs-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    window.addEventListener('select-feature-group', handleFeatureGroupSelection)
    return () => window.removeEventListener('select-feature-group', handleFeatureGroupSelection)
  }, [])

  return (
    <>
      <main>
        <section className="hero-section">
          <div className="hero-glow hero-glow-one" />
          <div className="hero-glow hero-glow-two" />
          <div className="hero-content page-width">
            <div className="hero-copy">
              <div className="trust-pill"><span />Trusted by communities (sample)</div>
              <h1>Visitor, society and <span>accounting</span> management system</h1>
              <p className="hero-description">Modern technology to make daily life in your community more convenient, secure and well organised.</p>
              <div className="form-frame" id="demo"><DemoForm /></div>
              <div className="trust-badges">
                <div className="trust-badge"><Shield size={17} fill="#58a4ff" /><span><b>Security-first</b><small>Certifications: placeholder</small></span></div>
                <div className="trust-badge"><CreditCard size={17} color="#53c8ee" /><span><b>Secure payments</b><small>Gateway: placeholder</small></span></div>
              </div>
            </div>

            <div className="hero-showcase">
              <div className="floating-note note-delivery"><Bell size={16} fill="#ffc85b" />Delivery arrived</div>
              <div className="phone-card">
                <div className="phone-greeting"><span className="mini-logo">⌂</span><b>Good evening 👋</b></div>
                <div className="phone-row"><span>Visitor at gate</span><span className="status-chip">Approve</span></div>
                <div className="phone-row"><span>Maintenance bill</span><span className="status-chip pay-chip">Pay now</span></div>
                <div className="phone-row"><span>Notice: Water supply</span><span className="status-chip">New</span></div>
              </div>
              <div className="floating-note note-receipt"><span>▤</span>Receipt sent</div>
              <div className="floating-note note-guard"><Shield size={16} fill="#56a9f5" />Guard checked in</div>
              <div className="app-download">
                <b>Download the ShubhaNivas app</b>
                <span>Your society management app for a convenient life</span>
                <div className="store-links"><a href="#app" onClick={(event) => event.preventDefault()}>🍎 iPhone</a><a href="#app" onClick={(event) => event.preventDefault()}>🤖 Android</a></div>
              </div>
            </div>
          </div>
          <div className="cityline" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
        </section>

        <section className="stats-section page-width" aria-label="Platform statistics">
          <div className="stats-card">
            <div><strong>120+</strong><span>Societies (sample)</span></div>
            <div><strong>18,000+</strong><span>Residents (sample)</span></div>
            <div><strong>2M+</strong><span>Visitors logged (sample)</span></div>
            <div><strong>99%</strong><span>Target uptime (sample)</span></div>
          </div>
        </section>

        <div className="service-ticker" aria-label="Platform features">
          <div>{[...services, ...services].map((service, index) => <span key={`${service}-${index}`}>{service}</span>)}</div>
        </div>

        <section className="feature-needs-section" id="feature-needs-section" aria-labelledby="feature-needs-title">
          <div className="page-width">
            <header className="feature-section-heading">
              <span className="feature-eyebrow">For every need</span>
              <h2 id="feature-needs-title">ShubhaNivas for every need</h2>
              <span className="heading-accent" />
              <p>Strengthen the security of your gated community and simplify everyday chores with one<br className="desktop-break" /> community management tool.</p>
              <div className="feature-tabs" role="tablist" aria-label="Features by role">
                {Object.entries(featureGroups).map(([key, group]) => (
                  <button key={key} id={`feature-tab-${key}`} role="tab" type="button" aria-selected={activeFeatureGroup === key} aria-controls="feature-card-panel" onClick={() => setActiveFeatureGroup(key)}>
                    {group.label}
                  </button>
                ))}
              </div>
            </header>
            <div className="feature-cards" id="feature-card-panel" role="tabpanel" aria-labelledby={`feature-tab-${activeFeatureGroup}`}>
              {featureGroups[activeFeatureGroup].cards.map(([icon, title, description]) => (
                <article className="feature-card" key={title}>
                  <div className="feature-card-icon" aria-hidden="true">{icon}</div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="product-tour-section" aria-labelledby="product-tour-title">
          <div className="page-width">
            <header className="feature-section-heading product-tour-heading">
              <span className="feature-eyebrow">Product tour</span>
              <h2 id="product-tour-title">One platform, every role</h2>
              <span className="heading-accent" />
            </header>
            <div className="product-tour-grid">
              <div className="dashboard-preview" aria-label="Sample society management dashboard">
                <div className="dashboard-browser-bar"><i /><i /><i /></div>
                <div className="dashboard-preview-body">
                  <div className="dashboard-kpis">
                    <div><span>Collected</span><strong>₹8.4L</strong></div>
                    <div><span>Open tickets</span><strong>12</strong></div>
                    <div><span>Visitors today</span><strong>146</strong></div>
                  </div>
                  <div className="dashboard-bars" aria-hidden="true">
                    {[45, 60, 52, 78, 68, 92].map((height, index) => <i key={height} className={index % 2 ? 'green-bar' : 'gold-bar'} style={{ height: `${height}%` }} />)}
                  </div>
                  <div className="dashboard-row"><span>Wing B – Lift not working</span><b className="dashboard-status pending">In progress</b></div>
                  <div className="dashboard-row"><span>Maintenance – Flat 402</span><b className="dashboard-status paid">Paid</b></div>
                </div>
              </div>
              <div className="product-tour-copy">
                <article>
                  <h3>Admin dashboard for committees</h3>
                  <p>Accounts, billing, helpdesk, notices and reports in one view, with exports ready for audits.</p>
                </article>
                <article>
                  <h3>Resident and guard apps</h3>
                  <p>Pay dues, approve visitors, raise issues and book Home Care from a phone, while guards log entries at the gate.</p>
                </article>
              </div>
            </div>
          </div>
        </section>

        <section className="community-section" aria-labelledby="community-title">
          <div className="page-width">
            <header className="feature-section-heading community-heading">
              <span className="feature-eyebrow">Community</span>
              <h2 id="community-title">Home Care and community marketplace</h2>
              <span className="heading-accent" />
            </header>
            <div className="community-cards">
              <article className="feature-card community-card">
                <div className="feature-card-icon" aria-hidden="true">🛠️</div>
                <h3>Home Care</h3>
                <p>Book plumbers, electricians and cleaners, then track and rate the service.</p>
              </article>
              <article className="feature-card community-card">
                <div className="feature-card-icon" aria-hidden="true">🏷️</div>
                <h3>Classifieds</h3>
                <p>Residents buy, sell and rent within their own community.</p>
              </article>
              <article className="feature-card community-card">
                <div className="feature-card-icon" aria-hidden="true">🏠</div>
                <h3>Property listings</h3>
                <p>List flats for rent or sale to verified neighbours.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="faq-section" aria-labelledby="faq-title">
          <div className="faq-content">
            <header className="feature-section-heading faq-heading">
              <span className="feature-eyebrow">FAQ</span>
              <h2 id="faq-title">Frequently asked questions</h2>
              <span className="heading-accent" />
            </header>
            <div className="faq-list">
              {faqs.map(([question, answer]) => (
                <details key={question} open={openFaq === question}>
                  <summary onClick={(event) => { event.preventDefault(); setOpenFaq((current) => current === question ? null : question) }}>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="society-cta-section" aria-labelledby="society-cta-title">
          <div className="society-cta-card">
            <h2 id="society-cta-title">See ShubhaNivas with your society’s data</h2>
            <p>Book a free walkthrough tailored to your community.</p>
            <a className="button button-gold" href="#demo" onClick={(event) => { event.preventDefault(); document.querySelector('.demo-form input')?.focus() }}>Get free demo</a>
          </div>
        </section>
      </main>

      <a className="sticky-demo button button-gold" href="#demo" onClick={(event) => { event.preventDefault(); document.querySelector('.demo-form input')?.focus() }}>Get free demo</a>
      <button className="whatsapp-button" aria-label="WhatsApp contact" onClick={() => window.alert('WhatsApp contact is a prototype placeholder.')}>
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.7A8.5 8.5 0 1 1 20.5 11.5Z" /><path d="M9 8.5c.3 2.7 2.8 5.2 5.5 5.5l1.1-1.2-2-1-1 .8c-.9-.4-1.8-1.3-2.2-2.2l.8-1-1-2Z" /></svg>
      </button>

    </>
  )
}
