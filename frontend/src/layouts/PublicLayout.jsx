import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { HeartPulse, Menu, X } from 'lucide-react';
import AuthFormMessage from '../components/auth/AuthFormMessage';
import LogoutButton from '../components/auth/LogoutButton';
import useAuth from '../auth/useAuth';
import './layouts.css';

const navLinks = [
  { to: '/', label: 'Home', end: true },
  { to: '/search', label: 'Find Hospitals' },
  { to: '/doctors', label: 'Doctors' },
  { to: '/departments', label: 'Departments' },
  { to: '/compare', label: 'Compare prices' },
];

const currentYear = new Date().getFullYear();

export default function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isLoading, sessionError } = useAuth();
  const location = useLocation();
  const portalPath = user?.roles?.includes('platform_admin')
    ? '/platform/dashboard'
    : user?.hospital_memberships?.some((membership) => membership.status === 'active')
      ? '/hospital/dashboard'
      : '';

  return (
    <div className="public-layout">
      <header className="public-navbar">
        <div className="container public-navbar__inner">
          <Link to="/" className="brand-link">
            <span className="brand-link__icon" aria-hidden="true">
              <HeartPulse size={18} />
            </span>
            <span>HealthNav</span>
          </Link>

          <nav className="public-nav" aria-label="Main navigation">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `public-nav__link ${isActive ? 'public-nav__link--active' : ''}`.trim()
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="public-navbar__actions">
            {!isLoading && (user ? (
              <>
                {portalPath && <Link to={portalPath} className="ui-btn ui-btn--ghost ui-btn--sm">My portal</Link>}
                <span className="public-navbar__account">{user.full_name}</span>
                <LogoutButton className="ui-btn ui-btn--primary ui-btn--sm" />
              </>
            ) : (
              <>
                <Link to="/login" className="ui-btn ui-btn--ghost ui-btn--sm">Log in</Link>
                <Link to="/register" className="ui-btn ui-btn--primary ui-btn--sm">Register</Link>
              </>
            ))}
          </div>

          <button
            type="button"
            className="public-navbar__menu-btn"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      {mobileOpen && (
        <div className="public-mobile-menu">
          <nav className="public-mobile-menu__links" aria-label="Mobile navigation">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `public-mobile-menu__link ${
                    isActive ? 'public-mobile-menu__link--active' : ''
                  }`.trim()
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="public-mobile-menu__actions">
            {!isLoading && (user ? (
              <>
                {portalPath && <Link to={portalPath} className="ui-btn ui-btn--secondary ui-btn--sm" onClick={() => setMobileOpen(false)}>My portal</Link>}
                <LogoutButton
                  className="ui-btn ui-btn--primary ui-btn--sm"
                  onLoggedOut={() => setMobileOpen(false)}
                />
              </>
            ) : (
              <>
                <Link to="/login" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={() => setMobileOpen(false)}>Log in</Link>
                <Link to="/register" className="ui-btn ui-btn--primary ui-btn--sm" onClick={() => setMobileOpen(false)}>Register</Link>
              </>
            ))}
          </div>
        </div>
      )}

      <main className="public-main">
        <div className="container">
          {location.state?.notice && <AuthFormMessage variant="success">{location.state.notice}</AuthFormMessage>}
          {sessionError && <AuthFormMessage>{sessionError}</AuthFormMessage>}
          <Outlet />
        </div>
      </main>

      <footer className="public-footer">
        <div className="container public-footer__inner">
          <span>&copy; {currentYear} HealthNav. Smart Hospital Discovery.</span>
          <div className="public-footer__links">
            <Link to="/hospital/dashboard">Hospital Portal</Link>
            <Link to="/admin/dashboard">Platform Admin</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
