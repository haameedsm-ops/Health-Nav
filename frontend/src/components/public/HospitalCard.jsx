import { Building2, MapPin } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Badge from '../ui/Badge';
import useAuth from '../../auth/useAuth';
import { isPatientItemSaved, toggleSavedPatientItem } from '../../utils/patientDiscoveryStorage';

export default function HospitalCard({ hospital }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState(isPatientItemSaved(user, 'hospital', hospital.id));
  return (
    <article className="hospital-result-card">
      <div className="hospital-result-card__image" role="img" aria-label={`${hospital.name} hospital image placeholder`}>
        <Building2 size={38} aria-hidden="true" />
        <span>Verified hospital</span>
      </div>
      <div className="hospital-result-card__body">
        <div className="hospital-result-card__title-row">
          <h2>{hospital.name}</h2>
          <Badge variant="info">{hospital.type}</Badge>
        </div>
        <p className="hospital-result-card__location">
          <MapPin size={16} aria-hidden="true" />
          {hospital.city}, India
        </p>
        <p className="hospital-result-card__description">{hospital.description}</p>
        <div className="hospital-result-card__meta">
          <div>
            <h3>Departments</h3>
            <ul className="hospital-result-card__tags">
              {(hospital.departments || []).slice(0, 5).map((department) => (
                <li key={typeof department === 'string' ? department : department.id}>
                  {typeof department === 'string' ? department : department.name}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Facilities</h3>
            <ul className="hospital-result-card__tags hospital-result-card__tags--muted">
              {(hospital.facilities || []).slice(0, 5).map((facility) => (
                <li key={typeof facility === 'string' ? facility : facility.id}>
                  {typeof facility === 'string' ? facility : facility.name}
                </li>
              ))}
            </ul>
          </div>
        </div>
        {user?.roles?.includes('patient') && (
          <button
            type="button"
            className="ui-btn ui-btn--secondary ui-btn--sm"
            onClick={() => setSaved(toggleSavedPatientItem(user, 'hospital', hospital))}
          >
            {saved ? 'Saved' : 'Save hospital'}
          </button>
        )}
        <Link
          className="ui-btn ui-btn--primary ui-btn--sm hospital-result-card__details"
          to={`/hospitals/${hospital.id}`}
        >
          View Details
        </Link>
      </div>
    </article>
  );
}
