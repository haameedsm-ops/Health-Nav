import { useEffect, useState } from 'react';
import { ArrowRight, Building2, Clock3, Bookmark, Stethoscope, Tags } from 'lucide-react';
import { Link } from 'react-router-dom';
import useAuth from '../../auth/useAuth';
import { getPatientDiscoveryState, toggleSavedPatientItem } from '../../utils/patientDiscoveryStorage';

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
  const [discovery, setDiscovery] = useState({ recent: [], savedHospitals: [], savedDoctors: [] });

  useEffect(() => {
    setDiscovery(getPatientDiscoveryState(user));
  }, [user]);

  const profileFields = [
    ['Name', Boolean(user.full_name?.trim())],
    ['Email', Boolean(user.email?.trim())],
    ['Phone', Boolean(user.phone?.trim())],
  ];
  const completedFields = profileFields.filter(([, complete]) => complete).length;
  const completion = Math.round((completedFields / profileFields.length) * 100);
  const missingFields = profileFields.filter(([, complete]) => !complete).map(([label]) => label);

  function refreshDiscovery() {
    setDiscovery(getPatientDiscoveryState(user));
  }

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

      <section className="patient-dashboard__completion" aria-labelledby="patient-completion-title">
        <div>
          <p className="homepage-section__eyebrow">Profile completion</p>
          <h2 id="patient-completion-title">{completion}% complete</h2>
          <p>{missingFields.length ? `Missing: ${missingFields.join(', ')}` : 'Your account profile is complete.'}</p>
        </div>
        <div className="patient-dashboard__progress" role="progressbar" aria-label="Patient profile completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow={completion}>
          <span style={{ width: `${completion}%` }} />
        </div>
      </section>

      <section className="patient-dashboard__recent" aria-labelledby="patient-recent-title">
        <div className="patient-dashboard__section-heading">
          <div>
            <p className="homepage-section__eyebrow">Continue exploring</p>
            <h2 id="patient-recent-title">Recently viewed</h2>
          </div>
        </div>
        {discovery.recent.length ? (
          <div className="patient-dashboard__entry-grid">
            {discovery.recent.map((item) => (
              <Link className="patient-dashboard__entry-card" to={item.href} key={`${item.type}-${item.id}`}>
                <span className="patient-dashboard__entry-icon">{item.type === 'hospital' ? <Building2 size={18} /> : <Stethoscope size={18} />}</span>
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.detail}</small>
                </span>
                <ArrowRight size={16} />
              </Link>
            ))}
          </div>
        ) : (
          <p className="patient-dashboard__empty"><Clock3 size={16} aria-hidden="true" /> No hospitals or doctors viewed yet.</p>
        )}
      </section>

      <section className="patient-dashboard__saved" aria-labelledby="patient-saved-title">
        <div className="patient-dashboard__section-heading">
          <div>
            <p className="homepage-section__eyebrow">This device</p>
            <h2 id="patient-saved-title">Saved hospitals and doctors</h2>
          </div>
        </div>
        {discovery.savedHospitals.length || discovery.savedDoctors.length ? (
          <div className="patient-dashboard__entry-grid">
            {[...discovery.savedHospitals, ...discovery.savedDoctors].map((item) => (
              <div className="patient-dashboard__entry-card" key={`${item.type}-${item.id}`}>
                <Link className="patient-dashboard__saved-link" to={item.href}>
                  <span className="patient-dashboard__entry-icon">{item.type === 'hospital' ? <Building2 size={18} /> : <Stethoscope size={18} />}</span>
                  <span>
                    <strong>{item.name}</strong>
                    <small>{item.detail}</small>
                  </span>
                </Link>
                <button
                  type="button"
                  className="patient-dashboard__remove"
                  onClick={() => {
                    toggleSavedPatientItem(user, item.type, item);
                    refreshDiscovery();
                  }}
                  aria-label={`Remove ${item.name} from saved items`}
                >
                  <Bookmark size={16} /> Remove
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="patient-dashboard__empty"><Bookmark size={16} aria-hidden="true" /> No saved hospitals or doctors yet.</p>
        )}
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
