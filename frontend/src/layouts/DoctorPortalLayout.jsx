import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Building2,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Stethoscope,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import LogoutButton from '../components/auth/LogoutButton';
import HealthNavLogo from '../components/common/HealthNavLogo';
import useAuth from '../auth/useAuth';
import './layouts.css';
import './doctor-portal.css';

const links = [
  { to: '/doctor/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/doctor/verification', label: 'Professional Verification', icon: ShieldCheck },
  { to: '/doctor/profile', label: 'Professional Profile', icon: UserRound },
  { to: '/doctor/affiliations', label: 'Hospital Affiliations', icon: Building2 },
  { to: '/doctor/listings', label: 'Hospital Listings & Claims', icon: ClipboardList },
];

export default function DoctorPortalLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const { user } = useAuth();
  const pageTitle = links.find((item) => item.to === location.pathname)?.label || 'Doctor Portal';

  return (
    <div className="admin-layout doctor-portal">
      {sidebarOpen && (
        <button
          type="button"
          className="admin-backdrop"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className={`admin-sidebar ${sidebarOpen ? 'admin-sidebar--open' : ''}`.trim()} aria-label="Doctor portal sidebar">
        <div className="admin-sidebar__brand">
          <Link to="/" className="admin-sidebar__brand-text">
            <HealthNavLogo variant="light" />
          </Link>
          <button type="button" className="admin-sidebar__close" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <span className="admin-sidebar__portal-tag">Doctor Portal</span>
        <nav className="admin-sidebar__nav">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => `admin-sidebar__link ${isActive ? 'admin-sidebar__link--active' : ''}`.trim()}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="admin-sidebar__footer">
          <Link to="/doctors" className="doctor-portal__public-link"><Stethoscope size={15} />Public Doctor Directory</Link>
          <LogoutButton className="doctor-portal__logout"><LogOut size={16} aria-hidden="true" />Log out</LogoutButton>
        </div>
      </aside>

      <div className="admin-main-wrap">
        <header className="admin-topbar">
          <div className="admin-topbar__left">
            <button type="button" className="admin-topbar__menu-btn" aria-label="Open sidebar" onClick={() => setSidebarOpen(true)}>
              <Menu size={20} />
            </button>
            <div className="doctor-portal__heading">
              <span className="admin-topbar__title">{pageTitle}</span>
              <span>{user?.full_name || user?.email || 'Doctor account'}</span>
            </div>
          </div>
          <span className="doctor-portal__identity"><Stethoscope size={16} aria-hidden="true" /> Doctor Portal</span>
        </header>
        <main className="admin-content"><Outlet /></main>
      </div>
    </div>
  );
}
