import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AuthFormMessage from '../auth/AuthFormMessage';
import DoctorCard from './DoctorCard';
import { HealthNavPageLoader } from '../common/HealthNavLoading';
import { listDoctors } from '../../services/doctorService';
import '../../pages/public/directory-pages.css';

export default function FeaturedDoctors() {
  const [doctors, setDoctors] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    listDoctors({ page_size: 3 })
      .then((result) => {
        if (active) setDoctors(result.results);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError?.response?.data?.error?.message
              || 'Unable to load public doctor profiles.',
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

  return (
    <section className="featured-doctors homepage-section">
      <div className="homepage-section__heading featured-hospitals__heading">
        <div>
          <p className="homepage-section__eyebrow">Care professionals</p>
          <h2>Doctors on HealthNav</h2>
          <p>Explore public doctor profiles, qualifications, and hospital affiliations.</p>
        </div>
        <Link to="/doctors" className="featured-hospitals__all-link">
          Browse all doctors
        </Link>
      </div>
      {isLoading && <HealthNavPageLoader label="Loading doctor profiles" rows={3} />}
      {error && <AuthFormMessage>{error}</AuthFormMessage>}
      {!isLoading && !error && doctors.length === 0 && (
        <p>No public doctor profiles are available yet.</p>
      )}
      <div className="featured-doctors__grid">
        {doctors.map((doctor) => <DoctorCard key={doctor.id} doctor={doctor} />)}
      </div>
    </section>
  );
}
