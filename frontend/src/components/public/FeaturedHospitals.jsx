import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import { HealthNavPageLoader } from '../common/HealthNavLoading';
import { Building2, MapPin } from 'lucide-react';
import { listHospitals } from '../../services/hospitalService';
import AuthFormMessage from '../auth/AuthFormMessage';

export default function FeaturedHospitals() {
  const navigate = useNavigate();
  const [hospitals, setHospitals] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    listHospitals({ page_size: 3 })
      .then((result) => {
        if (active) setHospitals(result.results);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError?.response?.data?.error?.message ||
              'Unable to load featured hospitals.',
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const goToDetails = (id) => {
    navigate(`/hospitals/${id}`);
  };

  return (
    <section className="featured-hospitals homepage-section">
      <div className="homepage-section__heading featured-hospitals__heading">
        <div>
          <p className="homepage-section__eyebrow">Discover care</p>
          <h2>Featured Hospitals</h2>
          <p>Explore hospitals listed on HealthNav and learn about their services.</p>
        </div>
        <Link to="/search" className="featured-hospitals__all-link">
          Explore all hospitals
        </Link>
      </div>
      {isLoading && <HealthNavPageLoader label="Loading featured hospitals" rows={3} />}
      {error && <AuthFormMessage>{error}</AuthFormMessage>}
      {!isLoading && !error && hospitals.length === 0 && (
        <p className="featured-hospitals__empty">No hospitals are available to feature yet.</p>
      )}
      <div className="featured-hospitals__grid">
        {hospitals.map((hospital) => (
          <Card key={hospital.id} className="featured-hospital-card">
            <div className="featured-hospital-card__placeholder" role="img" aria-label={`${hospital.name} image placeholder`}>
              <Building2 size={40} aria-hidden="true" />
            </div>
            <div className="featured-hospital-card__content">
              <h3>{hospital.name}</h3>
              <p className="featured-hospital-card__city">
                <MapPin size={16} aria-hidden="true" /> {hospital.city}
              </p>
              <p className="featured-hospital-card__description">
                {hospital.description}
              </p>
              <p className="featured-hospital-card__specialties">
                <strong>Specialties:</strong>{' '}
                {(hospital.departments || [])
                  .map((department) => typeof department === 'string' ? department : department.name)
                  .join(', ') || 'General care'}
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={() => goToDetails(hospital.id)}
              >
                View Details
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
