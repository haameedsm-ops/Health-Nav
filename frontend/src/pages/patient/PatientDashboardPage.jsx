import { ArrowRight, Building2, Stethoscope, Tags } from 'lucide-react';
import { Link } from 'react-router-dom';
import useAuth from '../../auth/useAuth';

const discoveryLinks = [
  {
    to: '/hospitals',
    title: 'Find a hospital',
    description: 'Browse hospitals and compare their services.',
    icon: Building2,
  },
  {
    to: '/doctors',
    title: 'Explore doctors',
    description: 'View public profiles, qualifications, and affiliations.',
    icon: Stethoscope,
  },
  {
    to: '/compare-prices',
    title: 'Compare prices',
    description: 'Explore available care and diagnostic pricing.',
    icon: Tags,
  },
];

export default function PatientDashboardPage() {
  const { user } = useAuth();

  return (
    <section className="patient-dashboard">
      <header className="patient-dashboard__header">
        <p className="homepage-section__eyebrow">Patient dashboard</p>
        <h1>Welcome, {user.full_name || 'HealthNav patient'}</h1>
        <p>Your account is ready. You can continue browsing HealthNav without leaving your dashboard.</p>
      </header>

      <section className="patient-dashboard__account" aria-labelledby="patient-account-title">
        <div>
          <p className="homepage-section__eyebrow">Your account</p>
          <h2 id="patient-account-title">Account details</h2>
        </div>
        <dl>
          <div>
            <dt>Name</dt>
            <dd>{user.full_name || 'Not provided'}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>{user.phone || 'Not provided'}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="patient-discovery-title">
        <div className="patient-dashboard__section-heading">
          <div>
            <p className="homepage-section__eyebrow">Discover care</p>
            <h2 id="patient-discovery-title">Where would you like to start?</h2>
          </div>
          <Link to="/" className="patient-dashboard__browse-link">Visit public homepage</Link>
        </div>
        <div className="patient-dashboard__links">
          {discoveryLinks.map(({ to, title, description, icon: Icon }) => (
            <Link className="patient-dashboard__link-card" key={to} to={to}>
              <span className="patient-dashboard__link-icon"><Icon size={22} aria-hidden="true" /></span>
              <span className="patient-dashboard__link-copy">
                <strong>{title}</strong>
                <span>{description}</span>
              </span>
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>
    </section>
  );
}
