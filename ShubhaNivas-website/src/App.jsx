import { lazy, Suspense, useEffect, useState } from 'react'
import Home from './pages/Home.jsx'
import About from './pages/About.jsx'
import PrivacyPolicy from './pages/PrivacyPolicy.jsx'
import TermsOfUse from './pages/TermsOfUse.jsx'
import AdminLogin from './pages/AdminLogin.jsx'
import { getAdminSession } from './lib/adminAuth.js'
import ResidentLogin from './pages/ResidentLogin.jsx'
import ResidentDashboard from './pages/resident/ResidentDashboard.jsx'
import { getResidentSession } from './lib/residentAuth.js'
import ShubhanivasLayout from './layouts/ShubhanivasLayout.jsx'
import './App.css'

const Blog = lazy(() => import('./pages/Blog.jsx'))
const Dashboard = lazy(() => import('./pages/admin/Dashboard.jsx'))

function getCurrentPage() {
  const route = window.location.hash.slice(1)
  if (route === 'about') return 'about'
  if (route === 'privacy-policy') return 'privacy-policy'
  if (route === 'terms-of-use') return 'terms-of-use'
  if (route === 'blog' || route.startsWith('blog-post/')) return 'blog'
  if (route === 'admin-login') return 'admin-login'
  if (route === 'admin-dashboard') return getAdminSession() ? 'admin-dashboard' : 'admin-login'
  if (route === 'resident-login') return 'resident-login'
  if (route === 'resident-dashboard') return getResidentSession() ? 'resident-dashboard' : 'resident-login'
  return 'home'
}

export default function App() {
  const [currentPage, setCurrentPage] = useState(getCurrentPage)

  useEffect(() => {
    const handleHashChange = () => setCurrentPage(getCurrentPage())
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    if (currentPage === 'about' || currentPage === 'blog' || currentPage === 'privacy-policy' || currentPage === 'terms-of-use' || currentPage === 'admin-login' || currentPage === 'admin-dashboard' || currentPage === 'resident-login' || currentPage === 'resident-dashboard') {
      window.scrollTo(0, 0)
      return
    }
    const targetId = window.location.hash.slice(1)
    if (!targetId || targetId === 'home' || targetId === 'about' || targetId === 'demo') return
    requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }, [currentPage])

  useEffect(() => {
    if (window.location.hash === '#admin-dashboard' && currentPage === 'admin-login') {
      window.location.hash = '#admin-login'
      setCurrentPage('admin-login')
    }
  }, [currentPage])

  useEffect(() => {
    if (window.location.hash === '#resident-dashboard' && currentPage === 'resident-login') {
      window.location.hash = '#resident-login'
      setCurrentPage('resident-login')
    }
  }, [currentPage])

  const page = currentPage === 'about'
    ? <About />
    : currentPage === 'privacy-policy'
      ? <PrivacyPolicy />
      : currentPage === 'terms-of-use'
        ? <TermsOfUse />
      : currentPage === 'blog'
        ? <Blog />
      : currentPage === 'admin-login'
        ? <AdminLogin />
        : currentPage === 'admin-dashboard'
          ? <Dashboard />
        : currentPage === 'resident-login'
          ? <ResidentLogin />
          : currentPage === 'resident-dashboard'
            ? <ResidentDashboard />
        : <Home />

  return <Suspense fallback={<div className="page-loading" role="status">Loading…</div>}>
    {currentPage === 'admin-dashboard' || currentPage === 'resident-dashboard' ? page : <ShubhanivasLayout>{page}</ShubhanivasLayout>}
  </Suspense>
}
