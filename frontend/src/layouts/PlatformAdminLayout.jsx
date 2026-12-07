import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  Bell,
  ClipboardList,
  ChevronDown,
  HeartPulse,
  LayoutDashboard,
  Menu,
  Search,
  ShieldCheck,
  Stethoscope,
  X,
} from 'lucide-react';
import Badge from '../components/ui/Badge';
import HealthNavLogo from '../components/common/HealthNavLogo';
import LogoutButton from '../components/auth/LogoutButton';
import useAuth from '../auth/useAuth';
import { getApiErrorMessage } from '../services/apiErrors';
import { listPlatformHospitals, PLATFORM_HOSPITALS_CHANGED_EVENT } from '../services/platformHospitalService';
import './layouts.css';
import './platform-admin.css';

const sidebarLinks = [
  { to: '/platform/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/platform/hospitals', label: 'Hospitals', icon: Building2 },
  { to: '/platform/hospital-approvals', label: 'Hospital Approvals', icon: ShieldCheck },
  { to: '/platform/professional-verifications', label: 'Professional Verifications', icon: Stethoscope },
  { to: '/platform/doctor-directory-disputes', label: 'Doctor Directory Disputes', icon: ClipboardList },
];

export default function PlatformAdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingError, setPendingError] = useState('');
  const pendingController = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const pageTitle = sidebarLinks.find((item) => location.pathname === item.to)?.label || 'Platform Administration';
  const { user } = useAuth();

  const updatePending = useCallback(async (signal) => {
    try {
      const result = await listPlatformHospitals({ status: 'pending', page_size: 1 }, { signal });
      if (!signal.aborted) {
        setPendingCount(result.count);
        setPendingError('');
      }
    } catch (error) {
      if (!signal.aborted) setPendingError(getApiErrorMessage(error, 'Could not load pending applications.'));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    pendingController.current = controller;
    updatePending(controller.signal);
    const refresh = () => {
      pendingController.current?.abort();
      const nextController = new AbortController();
      pendingController.current = nextController;
      updatePending(nextController.signal);
    };
    window.addEventListener(PLATFORM_HOSPITALS_CHANGED_EVENT, refresh);
    return () => {
      controller.abort();
      pendingController.current?.abort();
      pendingController.current = null;
      window.removeEventListener(PLATFORM_HOSPITALS_CHANGED_EVENT, refresh);
    };
  }, [updatePending]);

  function submitSearch(event) {
    event.preventDefault();
    const query = search.trim();
    navigate(query ? `/platform/hospitals?search=${encodeURIComponent(query)}` : '/platform/hospitals');
    setSearch('');
  }

  return (
    <div className="admin-layout platform-admin-layout">
      {sidebarOpen && (
        <div
          className="admin-backdrop"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`admin-sidebar ${sidebarOpen ? 'admin-sidebar--open' : ''}`.trim()}
        aria-label="Platform administrator sidebar"
      >
        <div className="admin-sidebar__brand">
          <Link to="/" className="admin-sidebar__brand-text">
            <HealthNavLogo variant="light" />
          </Link>
          <button
            type="button"
            className="admin-sidebar__close"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <span className="admin-sidebar__portal-tag">Platform Admin</span>

        <nav className="admin-sidebar__nav">
          {sidebarLinks.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `admin-sidebar__link ${
                  isActive ? 'admin-sidebar__link--active' : ''
                }`.trim()
              }
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="admin-sidebar__footer">
          <Link to="/" className="flex items-center gap-2">
            <HeartPulse size={14} aria-hidden="true" />
            <span>Public Portal</span>
          </Link>
        </div>
      </aside>

      <div className="admin-main-wrap">
        <header className="admin-topbar">
          <div className="admin-topbar__left">
            <button
              type="button"
              className="admin-topbar__menu-btn"
              aria-label="Open sidebar"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={20} />
            </button>
            <span className="admin-topbar__title">{pageTitle}</span>
          </div>

          <form className="platform-admin__search" role="search" onSubmit={submitSearch}>
            <Search size={16} aria-hidden="true" />
            <input aria-label="Search hospitals" placeholder="Search hospitals..." value={search} onChange={(event) => setSearch(event.target.value)} />
            <button type="submit">Search</button>
          </form>

          <div className="admin-topbar__user">
            <div className="platform-admin__popover-anchor">
              <button
                type="button"
                className="platform-admin__icon-button"
                aria-label={`Notifications, ${pendingCount} pending hospital approvals`}
                aria-expanded={notificationsOpen}
                onClick={() => { setNotificationsOpen((open) => !open); setProfileOpen(false); }}
              >
                <Bell size={18} aria-hidden="true" />
                {pendingCount > 0 && <span className="platform-admin__notification-count">{pendingCount}</span>}
              </button>
              {notificationsOpen && <div className="platform-admin__popover platform-admin__notifications">
                <strong>Hospital approvals</strong>
                <p>{pendingError || (pendingCount ? `${pendingCount} application${pendingCount === 1 ? '' : 's'} awaiting review.` : 'No pending applications.')}</p>
                <Link to="/platform/hospital-approvals?status=pending" onClick={() => setNotificationsOpen(false)}>Open approval queue</Link>
              </div>}
            </div>
            <Badge variant="info">Platform Admin</Badge>
            <div className="platform-admin__popover-anchor">
              <button
                type="button"
                className="platform-admin__profile-button"
                aria-label="Platform administrator profile menu"
                aria-expanded={profileOpen}
                onClick={() => { setProfileOpen((open) => !open); setNotificationsOpen(false); }}
              >
                <span className="admin-topbar__avatar" aria-hidden="true">
                  {(user?.full_name || 'Platform Admin').split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}
                </span>
                <ChevronDown size={14} aria-hidden="true" />
              </button>
              {profileOpen && <div className="platform-admin__popover platform-admin__profile-popover">
                <strong>{user?.full_name || 'Platform Administrator'}</strong>
                <span>{user?.email || 'Platform Admin account'}</span>
                <Link to="/" onClick={() => setProfileOpen(false)}><HeartPulse size={15} aria-hidden="true" />Public portal</Link>
                <LogoutButton className="platform-admin__logout" onLoggedOut={() => setProfileOpen(false)} />
              </div>}
            </div>
          </div>
        </header>

        <main className="admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
