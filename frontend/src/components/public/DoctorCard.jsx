import { ArrowRight, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import Badge from '../ui/Badge';

export default function DoctorCard({ doctor }) {
  const affiliations = doctor.affiliations || [];

  return (
    <article className="doctor-card">
      <div className="doctor-card__top">
        <div className="doctor-card__avatar" role="img" aria-label="Doctor profile image unavailable">
          <UserRound size={34} aria-hidden="true" />
        </div>
        <div className="doctor-card__badges">
          {doctor.credential_verified && <Badge variant="success">Verified credentials</Badge>}
          {doctor.specialization && <Badge variant="info">{doctor.specialization}</Badge>}
        </div>
      </div>
      <div className="doctor-card__content">
        <h2>{doctor.display_name}</h2>
        <p className="doctor-card__qualification">
          {doctor.qualifications || 'Qualifications not provided.'}
        </p>
        {doctor.experience_years != null && (
          <p className="doctor-card__experience">{doctor.experience_years} years of experience</p>
        )}
        {doctor.biography && <p className="doctor-card__biography">{doctor.biography}</p>}
        {affiliations.length > 0 && (
          <ul className="doctor-card__affiliations" aria-label="Hospital affiliations">
            {affiliations.map((affiliation) => (
              <li key={`${affiliation.hospital_id}-${affiliation.department_name || ''}`}>
                <Link to={`/hospitals/${affiliation.hospital_id}`}>
                  {affiliation.hospital_name}
                </Link>
                {affiliation.department_name && <span> · {affiliation.department_name}</span>}
              </li>
            ))}
          </ul>
        )}
        <Link
          className="ui-btn ui-btn--primary ui-btn--sm doctor-card__profile-link"
          to={`/doctors/${doctor.id}`}
        >
          View Profile <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
