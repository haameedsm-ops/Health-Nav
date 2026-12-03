import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Search, X } from 'lucide-react';
import AuthFormMessage from '../components/auth/AuthFormMessage';
import HealthNavLogo from '../components/common/HealthNavLogo';
import LogoutButton from '../components/auth/LogoutButton';
import useAuth from '../auth/useAuth';
import { getAuthenticatedLandingPath } from '../auth/routeAccess';
import './layouts.css';

const navLinks = [
  { to: '/', label: 'Home', end: true },
  { to: '/hospitals', label: 'Hospitals' },
  { to: '/doctors', label: 'Doctors' },
  { to: '/departments', label: 'Departments' },
  { to: '/compare-prices', label: 'Compare prices' },
];

const currentYear = new Date().getFullYear();

export default function PublicLayout({ children }) {
  const [openMenus, setOpenMenus] = useState({
    routeKey: '',
    mobile: false,
    profile: false,
  });
  const [searchQuery, setSearchQuery] = useState('');
  const profileRef = useRef(null);
  const { user, isLoading, sessionError } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const routeKey = `${location.pathname}${location.search}`;
  const sameRoute = openMenus.routeKey === routeKey;
  const mobileOpen = sameRoute && openMenus.mobile;
  const profileOpen = sameRoute && openMenus.profile;
  const isHomePage = location.pathname === '/' || location.pathname === '/explore';
  const dashboardPath = user?.roles?.includes('patient')
    ? '/patient/dashboard'
    : user
      ? getAuthenticatedLandingPath(user)
      : '';
  const accountName = user?.full_name || user?.email || 'HealthNav account';
  const avatarInitial = accountName.trim().charAt(0).toUpperCase() || 'U';

  const updateOpenMenus = useCallback((changes) => {
    setOpenMenus((current) => {
      let next = current.routeKey === routeKey
        ? current
        : { routeKey, mobile: false, profile: false };
      Object.entries(changes).forEach(([key, value]) => {
        next = {
          ...next,
          [key]: typeof value === 'function' ? value(next[key]) : value,
        };
      });
      return next;
    });
  }, [routeKey]);

  useEffect(() => {
    if (!profileOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!profileRef.current?.contains(event.target)) updateOpenMenus({ profile: false });
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') updateOpenMenus({ profile: false });
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [profileOpen, routeKey, updateOpenMenus]);

  const handleSearch = (event) => {
    event.preventDefault();
    const query = searchQuery.trim();
    updateOpenMenus({ mobile: false, profile: false });
    navigate(query ? `/search?q=${encodeURIComponent(query)}` : '/search');
  };

  const searchForm = (className) => (
    <form className={`public-navbar__search ${className}`} role="search" onSubmit={handleSearch}>
      <Search size={18} aria-hidden="true" />
      <input
        type="search"
        aria-label="Search doctors and hospitals"
        placeholder="Search doctors, hospitals"
        value={searchQuery}
        onChange={(event) => setSearchQuery(event.target.value)}
      />
      <button type="submit" aria-label="Submit search">
        <Search size={17} aria-hidden="true" />
      </button>
    </form>
  );

  return (
    <div className="public-layout">
      <header className="public-navbar">
        <div className="container public-navbar__inner">
          <Link
            to="/"
            className="brand-link"
            aria-label="HealthNav homepage"
            onClick={() => updateOpenMenus({ mobile: false, profile: false })}
          >
            <HealthNavLogo />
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
                onClick={() => updateOpenMenus({ mobile: false, profile: false })}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="public-navbar__actions">
            {!isLoading && (user ? (
              <>
                {searchForm('public-navbar__search--desktop')}
                <div className="public-navbar__profile" ref={profileRef}>
                  <button
                    type="button"
                    className="public-navbar__avatar"
                    aria-label={`Open account menu for ${accountName}`}
                    aria-expanded={profileOpen}
                    aria-haspopup="menu"
                    onClick={() => updateOpenMenus({ profile: (open) => !open })}
                  >
                    {avatarInitial}
                  </button>
                  <div
                    className={`public-navbar__profile-menu${profileOpen ? ' public-navbar__profile-menu--open' : ''}`}
                    role="menu"
                    aria-hidden={!profileOpen}
                    inert={!profileOpen}
                  >
                      <p className="public-navbar__profile-name">{accountName}</p>
                      <Link
                        to={dashboardPath}
                        role="menuitem"
                        onClick={() => updateOpenMenus({ profile: false, mobile: false })}
                      >
                        My dashboard
                      </Link>
                      <LogoutButton
                        className="public-navbar__logout"
                        onLoggedOut={() => updateOpenMenus({ profile: false, mobile: false })}
                      />
                  </div>
                </div>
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
            onClick={() => {
              updateOpenMenus({ profile: false, mobile: (open) => !open });
            }}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      {mobileOpen && (
        <div className="public-mobile-menu">
          {!isLoading && user && searchForm('public-navbar__search--mobile')}
          <nav className="public-mobile-menu__links" aria-label="Mobile navigation">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => updateOpenMenus({ mobile: false, profile: false })}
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
            {!isLoading && !user && (
              <>
                <Link to="/login" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={() => updateOpenMenus({ mobile: false })}>Log in</Link>
                <Link to="/register" className="ui-btn ui-btn--primary ui-btn--sm" onClick={() => updateOpenMenus({ mobile: false })}>Register</Link>
              </>
            )}
          </div>
        </div>
      )}

      <main className={`public-main${isHomePage ? ' public-main--home' : ''}`}>
        <div className={isHomePage ? 'public-home-container' : 'container'}>
          {location.state?.notice && <AuthFormMessage variant="success">{location.state.notice}</AuthFormMessage>}
          {sessionError && <AuthFormMessage>{sessionError}</AuthFormMessage>}
          {children || <Outlet />}
        </div>
      </main>

      <footer className="public-footer">
        <div className="container public-footer__inner">
          <div className="public-footer__brand">
            <Link to="/" aria-label="HealthNav home">
              <HealthNavLogo />
            </Link>
            <span>&copy; {currentYear} HealthNav. Smart Hospital Discovery.</span>
          </div>
          <div className="public-footer__links">
            <Link to="/hospitals">Hospitals</Link>
            <Link to="/doctors">Doctors</Link>
            <Link to="/departments">Departments</Link>
            <Link to="/compare-prices">Compare prices</Link>
            {!user?.roles?.includes('patient') && <Link to="/register/hospital">Register a hospital</Link>}
          </div>
        </div>
      </footer>
    </div>
  );
}
