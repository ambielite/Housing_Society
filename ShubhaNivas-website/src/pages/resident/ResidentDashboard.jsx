import { useState } from 'react'
import { Building2, House } from 'lucide-react'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import { getResidentSession, signOutResident } from '../../lib/residentAuth.js'

const sections = [
  { id: 'fresh-property', label: 'Fresh Property', Icon: House },
  { id: 'redevelopment-property', label: 'Redevelopment Property', Icon: Building2 },
]

export default function ResidentDashboard() {
  const [activeSection, setActiveSection] = useState('fresh-property')
  const session = getResidentSession()
  const user = session?.user
  const fullName = [user?.first_name, user?.middle_name, user?.last_name].filter(Boolean).join(' ') || user?.email || 'Resident'
  const section = activeSection === 'fresh-property'
    ? { title: 'Fresh Property', description: 'Fresh property information will be available here.' }
    : { title: 'Redevelopment Property', description: 'Redevelopment property information will be available here.' }

  const handleLogout = async () => {
    await signOutResident()
    window.location.hash = '#resident-login'
  }

  return (
    <DashboardLayout
      activeSection={activeSection}
      onSelect={setActiveSection}
      onLogout={handleLogout}
      user={user}
      sections={sections}
      panelLabel="Resident portal"
      dashboardHref="#resident-dashboard"
      sectionDescription={`Signed in as ${fullName}`}
      showSearch={false}
    >
      <section className="admin-panel" aria-live="polite">
        <div className="admin-panel-heading">
          <div><h2>{section.title}</h2><p>{section.description}</p></div>
        </div>
      </section>
    </DashboardLayout>
  )
}
