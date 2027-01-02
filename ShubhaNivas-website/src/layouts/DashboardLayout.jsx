import { useState } from 'react'
import { BarChart3, ExternalLink, FileText, LayoutDashboard, LogOut, Mail, Menu, Search, UsersRound, X } from 'lucide-react'

const adminSections = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'blogs', label: 'Blog posts', Icon: FileText },
  { id: 'enquiries', label: 'Enquiries', Icon: Mail },
  { id: 'residents', label: 'Manage Residents', Icon: UsersRound },
]

export default function DashboardLayout({ activeSection, onSelect, onLogout, user, searchValue, onSearchChange, enquiryCount = 0, sections = adminSections, panelLabel = 'Admin panel', dashboardHref = '#admin-dashboard', sectionDescription = 'ShubhaNivas website administration', showSearch = true, children }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const sectionTitle = sections.find((section) => section.id === activeSection)?.label || 'Overview'

  const selectSection = (section) => {
    onSelect(section)
    setMobileMenuOpen(false)
  }

  return (
    <div className="admin-app-shell">
      <button className={`admin-sidebar-backdrop${mobileMenuOpen ? ' is-visible' : ''}`} aria-label="Close admin menu" onClick={() => setMobileMenuOpen(false)} />
      <aside className={`admin-sidebar${mobileMenuOpen ? ' is-open' : ''}`}>
        <a className="admin-brand" href={dashboardHref} onClick={() => selectSection(sections[0]?.id)}>
          <img src="/images/branding/logo.png" alt="" />
          <span><b>ShubhaNivas</b><small>{panelLabel}</small></span>
        </a>
        <nav className="admin-sidebar-nav" aria-label={`${panelLabel} sections`}>
          {sections.map(({ id, label, Icon }) => (
            <button className={activeSection === id ? 'is-active' : ''} type="button" key={id} onClick={() => selectSection(id)}>
              <Icon size={18} /><span>{label}</span>{id === 'enquiries' && enquiryCount > 0 && <span className="admin-nav-count" aria-label={`${enquiryCount} new enquiries`}>{enquiryCount > 99 ? '99+' : enquiryCount}</span>}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-spacer" />
        <a className="admin-sidebar-link" href="#home"><ExternalLink size={17} />View website</a>
        <button className="admin-sidebar-link" type="button" onClick={onLogout}><LogOut size={17} />Sign out</button>
        <div className="admin-sidebar-user"><span>{(user?.first_name?.[0] || 'A').toUpperCase()}</span><div><b>{[user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'Administrator'}</b><small>{user?.email || 'Super Admin'}</small></div></div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <button className="admin-mobile-menu" type="button" aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
          <div className="admin-topbar-title"><span>{panelLabel}</span><h1>{sectionTitle}</h1></div>
          {showSearch && <label className="admin-search"><Search size={17} /><input value={searchValue} onChange={(event) => onSearchChange(event.target.value)} placeholder={`Search ${sectionTitle.toLowerCase()}…`} aria-label={`Search ${sectionTitle}`} /></label>}
          <span className="admin-avatar">{(user?.first_name?.[0] || 'A').toUpperCase()}</span>
        </header>
        <div className="admin-main-content">
          <div className="admin-page-section-title"><div><BarChart3 size={17} /><span>{sectionTitle}</span></div><small>{sectionDescription}</small></div>
          {children}
        </div>
      </main>
    </div>
  )
}
