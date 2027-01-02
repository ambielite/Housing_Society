import { ArrowRight } from 'lucide-react'
import { goToDemo } from '../lib/demoNavigation.js'
import Breadcrumbs from '../components/Breadcrumbs.jsx'

export default function About() {
  return (
    <main className="about-page">
      <Breadcrumbs items={[{ label: 'Home', href: '#home' }, { label: 'About us' }]} />
      <section className="about-hero">
        <div className="about-copy page-width">
          <span className="feature-eyebrow">About us</span>
          <h1>About ShubhaNivas</h1>
          <h2>Making Community Living Smarter, Safer, and Simpler</h2>
          <p className="about-lead">ShubhaNivas is designed with a vision to transform the way residential communities are managed by bringing modern technology, convenience, and security together on a single platform. Our goal is to simplify everyday housing society operations and create a comfortable, connected, and well-organized living experience for residents, society administrators, and management committees.</p>
        </div>
      </section>

      <div className="about-content page-width">
        <p>We understand that managing a residential society involves several responsibilities, including visitor management, maintenance collection, complaint resolution, staff coordination, communication, and keeping residents informed. Traditional methods of handling these activities can be time-consuming, difficult to track, and dependent on manual processes.</p>
        <p>That is why ShubhaNivas aims to bring these essential activities together through a digital housing society management solution.</p>

        <section className="about-text-section">
          <h2>Simplifying Everyday Society Management</h2>
          <p>ShubhaNivas aims to make residential community management more efficient by helping residents and administrators manage their daily activities with greater ease. From accessing society notices and managing maintenance-related information to submitting complaints and staying updated on community activities, our platform focuses on making important services more accessible.</p>
          <p>For society administrators and management committees, ShubhaNivas provides a centralized approach to managing society information, monitoring activities, organizing records, and improving communication with residents.</p>
        </section>

        <section className="about-text-section">
          <h2>A Better Living Experience for Every Resident</h2>
          <p>We believe that a well-managed residential community begins with transparent communication, organized operations, and the convenience of digital services.</p>
          <p>ShubhaNivas is built around the needs of modern residential communities, helping reduce administrative effort while improving the overall experience for residents. By bringing important society-related services into one place, we aim to make everyday interactions simpler and more convenient.</p>
        </section>

        <div className="about-principles">
          <section className="about-principle-card">
            <span className="feature-eyebrow">Our vision</span>
            <h2>Smarter communities, better living</h2>
            <p>Our vision is to build smarter residential communities where technology supports better management, stronger communication, improved security, and a more comfortable lifestyle for everyone.</p>
          </section>
          <section className="about-principle-card">
            <span className="feature-eyebrow">Our mission</span>
            <h2>Make society management simpler</h2>
            <p>Our mission is to simplify housing society management through accessible digital solutions that help residents, administrators, and management committees work together more efficiently.</p>
          </section>
        </div>

        <p className="about-signoff">ShubhaNivas — A Smarter Way to Live Together.</p>
        <a className="button button-gold about-demo-link" href="#demo" onClick={(event) => { event.preventDefault(); goToDemo() }}>Book a free demo <ArrowRight size={17} /></a>
      </div>
    </main>
  )
}
