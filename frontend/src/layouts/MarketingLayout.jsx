import { Link, Outlet } from 'react-router-dom';
import HealthNavLogo from '../components/common/HealthNavLogo';
import './marketing-layout.css';

const links = [
  { href: '/', label: 'Home' },
  { href: '/#about', label: 'About' },
  { href: '/#how-it-works', label: 'How It Works' },
  { href: '/#why-healthnav', label: 'Why HealthNav' },
  { href: '/#contact', label: 'Contact' },
];
const currentYear = new Date().getFullYear();

export default function MarketingLayout({ children }) {
  return (
    <div className="marketing-site">
      <header className="marketing-header">
        <div className="marketing-header__inner">
          <Link to="/" className="marketing-header__brand" aria-label="HealthNav home">
            <HealthNavLogo />
          </Link>
          <nav className="marketing-header__nav" aria-label="Main navigation">
            {links.map(({ href, label }) => (
              <a key={label} href={href} aria-current={href === '/' ? 'page' : undefined}>
                {label}
              </a>
            ))}
          </nav>
          <div className="marketing-header__actions">
            <Link to="/login" className="ui-btn ui-btn--primary ui-btn--sm">Log In</Link>
            <Link to="/register" className="ui-btn ui-btn--primary ui-btn--sm">Register</Link>
          </div>
        </div>
        <nav className="marketing-header__mobile-nav" aria-label="Mobile navigation">
          {links.map(({ href, label }) => (
            <a key={label} href={href} aria-current={href === '/' ? 'page' : undefined}>
              {label}
            </a>
          ))}
        </nav>
      </header>

      <main className="marketing-main">
        {children || <Outlet />}
      </main>

      <footer className="marketing-footer">
        <div className="marketing-footer__inner">
          <div className="marketing-footer__brand">
            <Link to="/" aria-label="HealthNav home"><HealthNavLogo /></Link>
            <p>Explore healthcare options and make more informed decisions with HealthNav.</p>
          </div>
          <div className="marketing-footer__links">
            <strong>Explore</strong>
            <Link to="/search">Hospitals</Link>
            <Link to="/doctors">Doctors</Link>
            <Link to="/departments">Departments</Link>
            <Link to="/explore">Explore HealthNav</Link>
          </div>
          <div className="marketing-footer__links" id="contact">
            <strong>Contact</strong>
            <span>Hospital contact details are available on each hospital profile.</span>
            <Link to="/search">Explore hospital listings</Link>
            <Link to="/register">Create an account</Link>
            <Link to="/login">Sign in</Link>
          </div>
          <div className="marketing-footer__bottom">
            <span>&copy; {currentYear} HealthNav. Smart Hospital Discovery.</span>
            <Link to="/explore">Public discovery portal</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
