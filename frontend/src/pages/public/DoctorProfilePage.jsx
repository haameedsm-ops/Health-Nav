import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Building2, MapPin, UserRound } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import Badge from '../../components/ui/Badge';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import { HealthNavPageLoader } from '../../components/common/HealthNavLoading';
import { getApiErrorMessage } from '../../services/apiErrors';
import { getDoctor } from '../../services/doctorService';
import useAuth from '../../auth/useAuth';
import { isPatientItemSaved, recordRecentDoctor, toggleSavedPatientItem } from '../../utils/patientDiscoveryStorage';
import './directory-pages.css';

const affiliationStatusVariants = {
  approved: 'success',
  ending_requested: 'neutral',
  ending_disputed: 'warning',
};

export default function DoctorProfilePage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [retryCount, setRetryCount] = useState(0);
  const requestKey = `${id}:${retryCount}`;
  const [saved, setSaved] = useState(false);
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
        if (active) {
          setProfile({ key: requestKey, doctor, notFound: false, error: '' });
          setSaved(isPatientItemSaved(user, 'doctor', doctor.id));
          if (user?.roles?.includes('patient')) recordRecentDoctor(user, doctor);
        }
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
  }, [id, requestKey, user]);

  const isLoading = profile.key !== requestKey;
  const doctor = isLoading ? null : profile.doctor;
  const affiliations = doctor?.affiliations || [];

  if (isLoading) {
    return <div className="directory-page"><HealthNavPageLoader label="Loading doctor profile" rows={2} /></div>;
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
          {doctor.credential_under_review && <Badge variant="warning">Credentials under review</Badge>}
          {doctor.professional_category && <Badge variant="neutral">{doctor.professional_category.replaceAll('_', ' ')}</Badge>}
          {doctor.specialization && <Badge variant="info">{doctor.specialization}</Badge>}
          <h1>{doctor.display_name}</h1>
          {user?.roles?.includes('patient') && (
            <button
              type="button"
              className="ui-btn ui-btn--secondary ui-btn--sm"
              onClick={() => setSaved(toggleSavedPatientItem(user, 'doctor', doctor))}
            >
              {saved ? 'Saved' : 'Save doctor'}
            </button>
          )}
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
          {doctor.consultation_fee != null && (
            <p><strong>Doctor-wide consultation fee:</strong> {doctor.currency} {doctor.consultation_fee}</p>
          )}
          <h3>Departments</h3>
          {affiliations.some((item) => item.department_name) ? (
            <ul className="directory-chip-list">
              {[...new Set(affiliations.map((item) => item.department_name).filter(Boolean))]
                .map((item) => <li key={item}>{item}</li>)}
            </ul>
          ) : <p>No department information is available.</p>}
        </Card>
        {doctor.hospital_listings?.length > 0 && (
          <Card className="directory-detail-card">
            <div className="directory-detail-card__heading">
              <p>Hospital-specific details</p><h2>Hospital listings</h2>
            </div>
            <ul className="doctor-profile-affiliations">
              {doctor.hospital_listings.map((listing) => (
                <li key={listing.id}>
                  <Link to={`/hospitals/${listing.hospital_id}`}>
                    <Building2 size={17} aria-hidden="true" />
                    <span>{listing.hospital_name}</span>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                  {listing.department_name && <p>{listing.department_name}</p>}
                  {listing.designation && <p>{listing.designation}</p>}
                  {!!listing.languages?.length && <p>Languages: {listing.languages.join(', ')}</p>}
                  {listing.consultation_fee != null && (
                    <p>{listing.currency} {listing.consultation_fee} · Hospital-specific fee</p>
                  )}
                  {listing.schedule?.length > 0 && (
                    <p>
                      Published schedule: {listing.schedule.map((slot) => (
                        `${slot.day} ${slot.start}–${slot.end}`
                      )).join(' · ')}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}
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
                  {affiliation.status_label && (
                    <Badge
                      className="doctor-affiliation-status"
                      variant={affiliationStatusVariants[affiliation.status] || 'neutral'}
                    >
                      {affiliation.status_label}
                    </Badge>
                  )}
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
