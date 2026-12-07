import { useEffect, useMemo, useState } from 'react';
import { Search, Stethoscope } from 'lucide-react';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import { HealthNavInlineLoader, HealthNavSkeleton } from '../../components/common/HealthNavLoading';
import DoctorCard from '../../components/public/DoctorCard';
import { getApiErrorMessage } from '../../services/apiErrors';
import { listDoctors } from '../../services/doctorService';
import './directory-pages.css';

export default function DoctorsDirectoryPage() {
  const [nameQuery, setNameQuery] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [hospital, setHospital] = useState('');
  const [minimumExperience, setMinimumExperience] = useState('');
  const [page, setPage] = useState(1);
  const [retryCount, setRetryCount] = useState(0);
  const [response, setResponse] = useState({
    key: '',
    count: 0,
    next: null,
    previous: null,
    results: [],
    error: '',
  });

  const filters = useMemo(() => ({
    name: nameQuery.trim(),
    specialization: specialization.trim(),
    hospital: hospital.trim(),
    min_experience: minimumExperience,
  }), [nameQuery, specialization, hospital, minimumExperience]);
  const requestKey = JSON.stringify({ ...filters, page, retryCount });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => {
      listDoctors(
        Object.fromEntries(
          Object.entries({ ...filters, page }).filter(([, value]) => value !== ''),
        ),
        { signal: controller.signal },
      )
        .then((result) => {
          if (active) setResponse({ key: requestKey, ...result, error: '' });
        })
        .catch((error) => {
          if (!active || controller.signal.aborted) return;
          setResponse({
            key: requestKey,
            count: 0,
            next: null,
            previous: null,
            results: [],
            error: getApiErrorMessage(error, 'Unable to load doctors. Please try again.'),
          });
        });
    }, 300);

    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [filters, page, requestKey]);

  const isLoading = response.key !== requestKey;
  const doctors = isLoading ? [] : response.results;
  const error = isLoading ? '' : response.error;
  const count = isLoading ? 0 : response.count;

  const clearFilters = () => {
    setNameQuery('');
    setSpecialization('');
    setHospital('');
    setMinimumExperience('');
    setPage(1);
  };

  return (
    <div className="directory-page">
      <header className="directory-page__header">
        <p className="directory-page__eyebrow">HealthNav directory</p>
        <h1>Find a doctor</h1>
        <p>Search verified doctors and explore their public hospital affiliations.</p>
      </header>

      <section className="directory-filters" aria-label="Search and filter doctors">
        <Input
          aria-label="Search doctors by name"
          icon={Search}
          placeholder="Search by doctor name"
          value={nameQuery}
          onChange={(event) => {
            setNameQuery(event.target.value);
            setPage(1);
          }}
        />
        <Input
          aria-label="Filter by specialization"
          list="doctor-specializations"
          placeholder="Specialization"
          value={specialization}
          onChange={(event) => {
            setSpecialization(event.target.value);
            setPage(1);
          }}
        />
        <datalist id="doctor-specializations">
          {[...new Set(response.results.map((doctor) => doctor.specialization).filter(Boolean))]
            .sort()
            .map((item) => <option key={item} value={item} />)}
        </datalist>
        <Input
          aria-label="Filter by hospital"
          placeholder="Hospital name or ID"
          value={hospital}
          onChange={(event) => {
            setHospital(event.target.value);
            setPage(1);
          }}
        />
        <select
          className="ui-input"
          aria-label="Filter by minimum experience"
          value={minimumExperience}
          onChange={(event) => {
            setMinimumExperience(event.target.value);
            setPage(1);
          }}
        >
          <option value="">Any experience</option>
          <option value="5">5+ years</option>
          <option value="10">10+ years</option>
          <option value="15">15+ years</option>
        </select>
        <button className="ui-btn ui-btn--secondary ui-btn--md" type="button" onClick={clearFilters}>
          Clear filters
        </button>
      </section>

      <div className="directory-results-count" aria-live="polite">
        <Stethoscope size={17} aria-hidden="true" />
        {isLoading ? (
          <HealthNavInlineLoader label="Loading doctors…" />
        ) : (
          <><strong>{count}</strong> {count === 1 ? 'doctor' : 'doctors'} found</>
        )}
      </div>

      {error ? (
        <div className="directory-request-error">
          <AuthFormMessage>{error}</AuthFormMessage>
          <button
            className="ui-btn ui-btn--secondary ui-btn--md"
            type="button"
            onClick={() => setRetryCount((current) => current + 1)}
          >
            Try again
          </button>
        </div>
      ) : isLoading ? (
        <HealthNavSkeleton rows={3} />
      ) : doctors.length ? (
        <section className="doctor-directory-grid" aria-label="Doctor results">
          {doctors.map((doctor) => <DoctorCard key={doctor.id} doctor={doctor} />)}
        </section>
      ) : (
        <EmptyState
          icon={Search}
          title="No doctors found"
          description="No verified doctors match these filters. Try another search or clear the filters."
          action={(
            <button className="ui-btn ui-btn--secondary ui-btn--md" type="button" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        />
      )}
      {!isLoading && !error && count > 0 && (
        <nav className="doctor-directory-pagination" aria-label="Doctor result pages">
          <button
            className="ui-btn ui-btn--secondary ui-btn--md"
            type="button"
            disabled={!response.previous}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Previous
          </button>
          <span>Page {page}</span>
          <button
            className="ui-btn ui-btn--secondary ui-btn--md"
            type="button"
            disabled={!response.next}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
