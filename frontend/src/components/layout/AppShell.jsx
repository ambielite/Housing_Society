import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import useAuth from '../../app/providers/useAuth';
import useSociety from '../../app/store/useSociety';
import SocietyIdPrompt from '../ui/SocietyIdPrompt';

export default function AppShell() {
  const { user } = useAuth();
  const { societyId } = useSociety();
  const { pathname } = useLocation();
  const needsSocietySelection = user?.roles?.includes('SUPER_ADMIN') && !societyId;
  const isGlobalSocietyAdminDirectory = pathname === '/users' || pathname === '/users/new';
  const isMultiSocietyModule = pathname === '/multi-society' || pathname.startsWith('/multi-society/');

  return (
    <div className="admin-layout">
      <Sidebar />
      <div className="main-wrapper">
        <Topbar />
        <main className="main-content">
          {needsSocietySelection && !isGlobalSocietyAdminDirectory && !isMultiSocietyModule ? (
            <section className="page-container">
              <header className="page-header">
                <div>
                  <p className="eyebrow">SOCIETY WORKSPACE</p>
                  <h1>Choose a society to continue</h1>
                  <p>Select a society from the top bar to view its dashboard and module information.</p>
                </div>
              </header>
              <SocietyIdPrompt />
            </section>
          ) : <Outlet />}
        </main>
        <footer className="admin-footer" aria-label="Site information">
          <span className="footer-copyright">© Housing Society Management Platform</span>
          <nav className="footer-links" aria-label="Footer links">
            <span>Privacy</span>
            <span>Terms</span>
            <span>Help centre</span>
          </nav>
          <span className="footer-status"><i aria-hidden="true" />All systems operational</span>
          <a
            className="footer-credit"
            href="https://ambielite.in/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Visit Ambi Elite Pvt Ltd website"
          >
            Powered by <strong>Ambi Elite Pvt Ltd</strong>
          </a>
        </footer>
      </div>
    </div>
  );
}
