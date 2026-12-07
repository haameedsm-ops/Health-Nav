import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Clock3,
  FlaskConical,
  Mail,
  MapPin,
  Navigation,
  Phone,
  Stethoscope,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import Badge from '../../components/ui/Badge';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import { HealthNavPageLoader } from '../../components/common/HealthNavLoading';
import { getHospital, getHospitalCollections } from '../../services/hospitalService';
import useAuth from '../../auth/useAuth';
import { isPatientItemSaved, recordRecentHospital, toggleSavedPatientItem } from '../../utils/patientDiscoveryStorage';
import './hospital-details.css';

function DetailsSection({ title, eyebrow, children, className = '' }) {
  return (
    <Card className={`hospital-details-section ${className}`.trim()}>
      <div className="hospital-details-section__heading">
        {eyebrow && <p>{eyebrow}</p>}
        <h2>{title}</h2>
      </div>
      {children}
    </Card>
  );
}

function formatHospitalAddress(hospital) {
  const streetAddress = (hospital.address || '').trim();
  const streetAddressLower = streetAddress.toLocaleLowerCase();
  const remainingParts = [hospital.city, hospital.state, hospital.postal_code]
    .filter(Boolean)
    .filter((part) => !streetAddressLower.includes(String(part).toLocaleLowerCase()));

  return [streetAddress, ...remainingParts].filter(Boolean).join(', ');
}

function HospitalLocation({ hospital }) {
  const address = formatHospitalAddress(hospital);
  return (
    <div className="hospital-location">
      <div className="hospital-location__illustration" aria-hidden="true">
        <span className="hospital-location__road hospital-location__road--one" />
        <span className="hospital-location__road hospital-location__road--two" />
        <span className="hospital-location__marker"><MapPin size={28} /></span>
        <span className="hospital-location__label">{hospital.city}</span>
      </div>
      <div className="hospital-location__address">
        <MapPin size={18} aria-hidden="true" />
        <p>{address || 'Address not provided'}</p>
      </div>
      {hospital.latitude != null && hospital.longitude != null && (
        <p className="hospital-location__note">
          <Navigation size={14} aria-hidden="true" />
          Map coordinates available.
        </p>
      )}
    </div>
  );
}

export default function HospitalDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [hospital, setHospital] = useState(null);
  const [collections, setCollections] = useState({
    departments: [],
    facilities: [],
    services: [],
    diagnostics: [],
    affiliated_doctors: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');
    setNotFound(false);

    getHospital(id)
      .then(async (hospitalData) => {
        const collectionData = await getHospitalCollections(id);
        if (!active) return;
        setHospital(hospitalData);
        setCollections(collectionData);
        setSaved(isPatientItemSaved(user, 'hospital', hospitalData.id));
        if (user?.roles?.includes('patient')) recordRecentHospital(user, hospitalData);
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError?.response?.status === 404) setNotFound(true);
        else {
          setError(
            requestError?.response?.data?.error?.message ||
              'Unable to load this hospital. Please try again.',
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, user]);

  if (isLoading) {
    return <div className="hospital-details-page"><HealthNavPageLoader label="Loading hospital details" rows={4} /></div>;
  }

  if (error) {
    return (
      <div className="hospital-details-page">
        <AuthFormMessage>{error}</AuthFormMessage>
      </div>
    );
  }

  if (notFound || !hospital) {
    return (
      <div className="hospital-details-page hospital-details-page--not-found">
        <EmptyState
          icon={Building2}
          title="Hospital not found"
          description="This hospital is not currently available in the public directory."
          action={
            <Link className="ui-btn ui-btn--primary ui-btn--md" to="/search">
              Search hospitals
            </Link>
          }
        />
      </div>
    );
  }

  const departments = collections.departments.length
    ? collections.departments
    : hospital.departments;
  const facilities = collections.facilities.length
    ? collections.facilities
    : hospital.facilities;
  const services = collections.services;
  const diagnostics = collections.diagnostics;
  const affiliatedDoctors = collections.affiliated_doctors.filter((doctor) => (
    doctor.credential_verified
    && doctor.affiliations?.some((affiliation) => (
      Number(affiliation.hospital_id) === Number(hospital.id)
      && affiliation.status === 'approved'
    ))
  ));

  return (
    <div className="hospital-details-page">
      <nav className="hospital-details-breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span aria-hidden="true">/</span>
        <Link to="/search">Search Hospitals</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{hospital.name}</span>
      </nav>

      <Link to="/search" className="hospital-details-back">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to Search
      </Link>

      <header className="hospital-profile-header">
        <div className="hospital-profile-header__image" role="img" aria-label={`${hospital.name} hospital image placeholder`}>
          <Building2 size={64} aria-hidden="true" />
          <span>Verified hospital</span>
        </div>
        <div className="hospital-profile-header__content">
          <div className="hospital-profile-header__badges">
            {hospital.type && <Badge variant="info">{hospital.type}</Badge>}
            <Badge variant="neutral">Approved listing</Badge>
          </div>
          <h1>{hospital.name}</h1>
          {user?.roles?.includes('patient') && (
            <button
              type="button"
              className="ui-btn ui-btn--secondary ui-btn--sm"
              onClick={() => setSaved(toggleSavedPatientItem(user, 'hospital', hospital))}
            >
              {saved ? 'Saved' : 'Save hospital'}
            </button>
          )}
          <p className="hospital-profile-header__location">
            <MapPin size={17} aria-hidden="true" />
            {hospital.city}{hospital.state ? `, ${hospital.state}` : ''}
          </p>
          <p className="hospital-profile-header__description">
            {hospital.description || 'No description has been added yet.'}
          </p>
          <div className="hospital-profile-header__quick-contact">
            {hospital.phone && <span><Phone size={15} aria-hidden="true" /> {hospital.phone}</span>}
            {hospital.available_24_hours && <span><Clock3 size={15} aria-hidden="true" /> Available 24 hours</span>}
          </div>
        </div>
      </header>

      <div className="hospital-details-grid">
        <div className="hospital-details-main">
          <DetailsSection eyebrow="Get to know us" title="About this hospital">
            <p className="hospital-details-copy">
              {hospital.description || 'Public profile information will appear here when available.'}
            </p>
          </DetailsSection>

          <DetailsSection eyebrow="Care specialties" title="Departments">
            {departments.length ? (
              <ul className="hospital-details-tags">
                {departments.map((department) => (
                  <li key={department.id || department}>
                    <Stethoscope size={15} aria-hidden="true" />
                    {typeof department === 'string' ? department : department.name}
                  </li>
                ))}
              </ul>
            ) : <p>No departments are listed yet.</p>}
          </DetailsSection>

          <DetailsSection eyebrow="Verified care team" title="Doctors">
            {affiliatedDoctors.length ? (
              <ul className="hospital-services-list">
                {affiliatedDoctors.map((doctor) => {
                  const affiliation = doctor.affiliations.find((item) => Number(item.hospital_id) === Number(hospital.id));
                  const hospitalListing = doctor.hospital_listings?.find(
                    (item) => Number(item.hospital_id) === Number(hospital.id),
                  );
                  return (
                    <li key={doctor.id}>
                      <div className="hospital-offering">
                        <strong>
                          <Link to={`/doctors/${doctor.id}`}>{doctor.display_name}</Link>
                        </strong>
                        <span>{doctor.specialization || 'Specialization not listed'}</span>
                        {affiliation.designation && <span>{affiliation.designation}</span>}
                        {affiliation.department_name && <span>{affiliation.department_name}</span>}
                        <span>{doctor.qualifications || 'Qualifications not listed'}</span>
                        {!!doctor.languages?.length && <span>Languages: {doctor.languages.join(', ')}</span>}
                        <Badge variant="success">Professionally verified · Approved affiliation</Badge>
                        {(hospitalListing?.consultation_fee ?? doctor.consultation_fee) != null && (
                          <span className="hospital-offering__price">
                            {hospitalListing?.consultation_fee != null ? 'Hospital-specific fee' : 'Consultation fee'}:{' '}
                            {hospitalListing?.currency || doctor.currency} {hospitalListing?.consultation_fee ?? doctor.consultation_fee}
                          </span>
                        )}
                        {hospitalListing?.schedule?.length > 0 && (
                          <span>
                            Published schedule: {hospitalListing.schedule.map((slot) => (
                              `${slot.day} ${slot.start}–${slot.end}`
                            )).join(' · ')}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : <p>No doctors are listed at this hospital yet.</p>}
          </DetailsSection>

          <DetailsSection eyebrow="On-site support" title="Facilities">
            {facilities.length ? (
              <ul className="hospital-facility-list">
                {facilities.map((facility) => (
                  <li key={facility.id || facility}>
                    <span className="hospital-facility-list__icon"><Building2 size={17} aria-hidden="true" /></span>
                    {typeof facility === 'string' ? facility : facility.name}
                  </li>
                ))}
              </ul>
            ) : <p>No facilities are listed yet.</p>}
          </DetailsSection>

          <DetailsSection eyebrow="Care available" title="Services">
            {services.length ? (
              <ul className="hospital-services-list">
                {services.map((service) => (
                  <li key={service.id}>
                    <div className="hospital-offering">
                      <strong>{service.name}</strong>
                      {service.category && <span className="hospital-offering__category">{service.category}</span>}
                      {service.department_name && <span>{service.department_name}</span>}
                      {service.description && <p>{service.description}</p>}
                      {service.price != null && <span className="hospital-offering__price">{service.currency} {service.price}</span>}
                      <Link to={`/compare?name=${encodeURIComponent(service.name)}`}>
                        Compare published prices
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p>No public services are listed yet.</p>}
          </DetailsSection>

          <DetailsSection eyebrow="Tests and screening" title="Diagnostics">
            {diagnostics.length ? (
              <ul className="hospital-services-list">
                {diagnostics.map((diagnostic) => (
                  <li key={diagnostic.id}>
                    <div className="hospital-offering">
                      <strong><FlaskConical size={15} aria-hidden="true" /> {diagnostic.name}</strong>
                      {diagnostic.category && <span className="hospital-offering__category">{diagnostic.category}</span>}
                      {diagnostic.department_name && <span>{diagnostic.department_name}</span>}
                      {diagnostic.description && <p>{diagnostic.description}</p>}
                      {diagnostic.price != null && <span className="hospital-offering__price">{diagnostic.currency} {diagnostic.price}</span>}
                      {diagnostic.turnaround_time_minutes != null && (
                        <span>Turnaround: {diagnostic.turnaround_time_minutes} minutes</span>
                      )}
                      <Link to={`/compare?type=diagnostics&name=${encodeURIComponent(diagnostic.name)}`}>
                        Compare published prices
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p>No public diagnostic tests are listed yet.</p>}
          </DetailsSection>
        </div>

        <aside className="hospital-details-aside">
          <DetailsSection eyebrow="Get in touch" title="Contact information">
            <address className="hospital-contact-list">
              <div>
                <span className="hospital-contact-list__icon"><MapPin size={17} aria-hidden="true" /></span>
                <p>{formatHospitalAddress(hospital)}</p>
              </div>
              {hospital.phone && (
                <a href={`tel:${hospital.phone.replaceAll(' ', '')}`}>
                  <span className="hospital-contact-list__icon"><Phone size={17} aria-hidden="true" /></span>
                  <span>{hospital.phone}</span>
                </a>
              )}
              {hospital.email && (
                <a href={`mailto:${hospital.email}`}>
                  <span className="hospital-contact-list__icon"><Mail size={17} aria-hidden="true" /></span>
                  <span>{hospital.email}</span>
                </a>
              )}
              {hospital.website && (
                <a href={hospital.website} target="_blank" rel="noreferrer">
                  <span className="hospital-contact-list__icon"><ArrowUpRight size={17} aria-hidden="true" /></span>
                  <span>{hospital.website.replace(/^https?:\/\//, '')}</span>
                </a>
              )}
            </address>
          </DetailsSection>

          <DetailsSection eyebrow="Find us" title="Location">
            <HospitalLocation hospital={hospital} />
          </DetailsSection>
        </aside>
      </div>
    </div>
  );
}
