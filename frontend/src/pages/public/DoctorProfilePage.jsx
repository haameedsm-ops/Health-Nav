import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Building2, MapPin, UserRound } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import Badge from '../../components/ui/Badge';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import { getApiErrorMessage } from '../../services/apiErrors';
import { getDoctor } from '../../services/doctorService';
import './directory-pages.css';

export default function DoctorProfilePage() {
  const { id } = useParams();
  const [retryCount, setRetryCount] = useState(0);
  const requestKey = `${id}:${retryCount}`;
  const [profile, setProfile] = useState({
    key: '',
    doctor: null,
    notFound: false,
    error: '',
  });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    getDoctor(id, { signal: controller.signal })
      .then((doctor) => {
        if (active) setProfile({ key: requestKey, doctor, notFound: false, error: '' });
      })
      .catch((error) => {
        if (!active || controller.signal.aborted) return;
        if (error?.response?.status === 404) {
          setProfile({ key: requestKey, doctor: null, notFound: true, error: '' });
        } else {
          setProfile({
            key: requestKey,
            doctor: null,
            notFound: false,
            error: getApiErrorMessage(error, 'Unable to load this doctor. Please try again.'),
          });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [id, requestKey]);

  const isLoading = profile.key !== requestKey;
  const doctor = isLoading ? null : profile.doctor;
  const affiliations = doctor?.affiliations || [];

  if (isLoading) {
    return <div className="directory-page" role="status">Loading doctor profile…</div>;
  }

  if (profile.error) {
    return (
      <div className="directory-page">
        <AuthFormMessage>{profile.error}</AuthFormMessage>
        <button
          className="ui-btn ui-btn--secondary ui-btn--md"
          type="button"
          onClick={() => setRetryCount((current) => current + 1)}
        >
          Try again
        </button>
      </div>
    );
  }

  if (profile.notFound || !doctor) {
    return (
      <div className="directory-page directory-page--not-found">
        <EmptyState
          icon={UserRound}
          title="Doctor not found"
          description="This doctor is not currently available in the public directory."
          action={<Link className="ui-btn ui-btn--primary ui-btn--md" to="/doctors">Browse doctors</Link>}
        />
      </div>
    );
  }

  return (
    <div className="doctor-profile-page">
      <nav className="directory-breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Home</Link><span aria-hidden="true">/</span>
        <Link to="/doctors">Doctors</Link><span aria-hidden="true">/</span>
        <span aria-current="page">{doctor.display_name}</span>
      </nav>
      <Link to="/doctors" className="directory-back-link">
        <ArrowLeft size={16} aria-hidden="true" /> Back to Doctors
      </Link>

      <header className="doctor-profile-header">
        <div className="doctor-profile-header__avatar" role="img" aria-label="Doctor profile image unavailable">
          <UserRound size={72} aria-hidden="true" />
          <span>Profile image unavailable</span>
        </div>
        <div className="doctor-profile-header__content">
          {doctor.credential_verified && <Badge variant="success">Verified credentials</Badge>}
          {doctor.professional_category && <Badge variant="neutral">{doctor.professional_category.replaceAll('_', ' ')}</Badge>}
          {doctor.specialization && <Badge variant="info">{doctor.specialization}</Badge>}
          <h1>{doctor.display_name}</h1>
          <p className="doctor-profile-header__qualification">
            {doctor.qualifications || 'Qualifications not provided.'}
          </p>
          {doctor.experience_years != null && (
            <p className="doctor-profile-header__experience">
              {doctor.experience_years} years of experience
            </p>
          )}
          {doctor.languages.length > 0 && (
            <p className="doctor-profile-header__qualification">
              Languages: {doctor.languages.join(', ')}
            </p>
          )}
        </div>
      </header>

      <div className="doctor-profile-grid">
        <Card className="directory-detail-card">
          <div className="directory-detail-card__heading">
            <p>Professional overview</p><h2>About {doctor.display_name}</h2>
          </div>
          <p>{doctor.biography || 'No professional biography is available.'}</p>
          <h3>Departments</h3>
          {affiliations.some((item) => item.department_name) ? (
            <ul className="directory-chip-list">
              {[...new Set(affiliations.map((item) => item.department_name).filter(Boolean))]
                .map((item) => <li key={item}>{item}</li>)}
            </ul>
          ) : <p>No department information is available.</p>}
        </Card>
        <Card className="directory-detail-card">
          <div className="directory-detail-card__heading">
            <p>Professional affiliations</p><h2>Hospitals</h2>
          </div>
          {affiliations.length > 0 ? (
            <ul className="doctor-profile-affiliations">
              {affiliations.map((affiliation) => (
                <li key={`${affiliation.hospital_id}-${affiliation.department_name || ''}`}>
                  <Link to={`/hospitals/${affiliation.hospital_id}`}>
                    <Building2 size={17} aria-hidden="true" />
                    <span>{affiliation.hospital_name}</span>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                  {affiliation.department_name && <p>{affiliation.department_name}</p>}
                  {affiliation.city && (
                    <p className="doctor-profile-affiliations__city">
                      <MapPin size={14} aria-hidden="true" /> {affiliation.city}
                    </p>
                  )}
                  {affiliation.designation && <p>{affiliation.designation}</p>}
                </li>
              ))}
            </ul>
          ) : <p>No public hospital affiliations are available.</p>}
        </Card>
      </div>
    </div>
  );
}
