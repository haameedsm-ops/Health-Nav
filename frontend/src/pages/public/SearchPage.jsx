import { useEffect, useMemo, useState } from 'react';
import { Filter } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import Button from '../../components/ui/Button';
import DoctorCard from '../../components/public/DoctorCard';
import HospitalFilters from '../../components/public/HospitalFilters';
import HospitalResults from '../../components/public/HospitalResults';
import HospitalSearchForm from '../../components/public/HospitalSearchForm';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import { getApiErrorMessage } from '../../services/apiErrors';
import { listDoctors } from '../../services/doctorService';
import { listHospitals } from '../../services/hospitalService';
import './directory-pages.css';
import './search.css';

function DoctorSearchResults({ query }) {
  const [results, setResults] = useState({ doctors: [], error: '', loading: true });

  useEffect(() => {
    let active = true;
    listDoctors({ name: query, page_size: 3 })
      .then(({ results: doctors }) => {
        if (active) setResults({ doctors, error: '', loading: false });
      })
      .catch((error) => {
        if (active) {
          setResults({
            doctors: [],
            error: getApiErrorMessage(error, 'Unable to search doctor profiles.'),
            loading: false,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [query]);

  return (
    <section className="hospital-search-page__doctor-results" aria-label="Doctor results">
      <h2>Doctor matches</h2>
      {results.loading && <p role="status">Searching doctor profiles…</p>}
      {results.error && <AuthFormMessage>{results.error}</AuthFormMessage>}
      {!results.loading && !results.error && results.doctors.length === 0 && (
        <p>No doctors matched this search.</p>
      )}
      {results.doctors.length > 0 && (
        <div className="hospital-search-page__doctor-grid">
          {results.doctors.map((doctor) => <DoctorCard key={doctor.id} doctor={doctor} />)}
        </div>
      )}
    </section>
  );
}

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [hospitals, setHospitals] = useState([]);
  const [count, setCount] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [hasPreviousPage, setHasPreviousPage] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const currentPage = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');

    const params = {
      q: searchParams.get('q') || undefined,
      city: searchParams.get('city') || undefined,
      page: currentPage,
      page_size: 100,
    };
    const departments = searchParams.getAll('department');
    const facilities = searchParams.getAll('facility');
    const types = searchParams.getAll('type');
    if (departments.length) params.department = departments;
    if (facilities.length) params.facility = facilities;
    if (types.length) params.type = types[0];

    listHospitals(params)
      .then((result) => {
        if (!active) return;
        setHospitals(result.results);
        setCount(result.count);
        setHasNextPage(Boolean(result.next));
        setHasPreviousPage(Boolean(result.previous));
      })
      .catch((requestError) => {
        if (!active) return;
        setHospitals([]);
        setCount(0);
        setHasNextPage(false);
        setHasPreviousPage(false);
        setError(
          requestError?.response?.data?.error?.message ||
            'Unable to load hospitals. Please try again.',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [searchParams, currentPage]);

  const sortedHospitals = useMemo(() => {
    const results = [...hospitals];
    const sort = searchParams.get('sort') || 'recommended';
    if (sort === 'name-asc') return results.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'name-desc') return results.sort((a, b) => b.name.localeCompare(a.name));
    return results;
  }, [hospitals, searchParams]);

  const updateFilter = (key, value) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('page');
    const currentValues = nextParams.getAll(key);
    nextParams.delete(key);
    const nextValues = currentValues.includes(value)
      ? currentValues.filter((item) => item !== value)
      : [...currentValues, value];
    nextValues.forEach((item) => nextParams.append(key, item));
    setSearchParams(nextParams);
  };

  const clearFilters = () => {
    const nextParams = new URLSearchParams(searchParams);
    ['department', 'facility', 'type'].forEach((key) => nextParams.delete(key));
    nextParams.delete('page');
    setSearchParams(nextParams);
  };

  const changeSort = (event) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('page');
    if (event.target.value === 'recommended') nextParams.delete('sort');
    else nextParams.set('sort', event.target.value);
    setSearchParams(nextParams);
  };

  const changePage = (page) => {
    const nextParams = new URLSearchParams(searchParams);
    if (page === 1) nextParams.delete('page');
    else nextParams.set('page', String(page));
    setSearchParams(nextParams);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeFilterCount =
    searchParams.getAll('department').length +
    searchParams.getAll('facility').length +
    searchParams.getAll('type').length;

  const departmentOptions = useMemo(() => {
    const names = new Set();
    sortedHospitals.forEach((hospital) => {
      (hospital.departments || []).forEach((item) => names.add(typeof item === 'string' ? item : item.name));
    });
    return [...names].filter(Boolean).sort();
  }, [sortedHospitals]);
  const facilityOptions = useMemo(() => {
    const names = new Set();
    sortedHospitals.forEach((hospital) => {
      (hospital.facilities || []).forEach((item) => names.add(typeof item === 'string' ? item : item.name));
    });
    return [...names].filter(Boolean).sort();
  }, [sortedHospitals]);
  const typeOptions = useMemo(
    () => [...new Set(sortedHospitals.map((hospital) => hospital.type).filter(Boolean))].sort(),
    [sortedHospitals],
  );

  return (
    <div className="hospital-search-page">
      <header className="hospital-search-page__header">
        <div>
          <p className="hospital-search-page__eyebrow">HealthNav discovery</p>
          <h1>Find a hospital</h1>
          <p>Explore approved hospitals by name, location, department and facilities.</p>
        </div>
      </header>

      <HospitalSearchForm
        key={searchParams.toString()}
        departments={departmentOptions}
      />

      <div className="hospital-search-page__toolbar">
        <p aria-live="polite">
          <strong>{count}</strong>{' '}
          {count === 1 ? 'hospital' : 'hospitals'} found
        </p>
        <div className="hospital-search-page__controls">
          <Button
            variant="secondary"
            className="hospital-search-page__filter-toggle"
            aria-expanded={mobileFiltersOpen}
            aria-controls="hospital-search-filters"
            onClick={() => setMobileFiltersOpen((open) => !open)}
          >
            <Filter size={16} aria-hidden="true" />
            Filters{activeFilterCount ? ` (${activeFilterCount})` : ''}
          </Button>
          <label className="hospital-search-page__sort">
            <span>Sort by</span>
            <select
              className="ui-input"
              aria-label="Sort hospitals"
              value={searchParams.get('sort') || 'recommended'}
              onChange={changeSort}
            >
              <option value="recommended">Recommended</option>
              <option value="name-asc">Hospital name (A–Z)</option>
              <option value="name-desc">Hospital name (Z–A)</option>
            </select>
          </label>
        </div>
      </div>

      <div className="hospital-search-page__content">
        <HospitalFilters
          searchParams={searchParams}
          onToggle={updateFilter}
          onClear={clearFilters}
          onClose={() => setMobileFiltersOpen(false)}
          mobileOpen={mobileFiltersOpen}
          departments={departmentOptions}
          facilities={facilityOptions}
          types={typeOptions}
        />
        {mobileFiltersOpen && (
          <button
            className="hospital-search-page__backdrop"
            type="button"
            aria-label="Close filters"
            onClick={() => setMobileFiltersOpen(false)}
          />
        )}
        <section className="hospital-search-page__results" aria-label="Hospital results">
          {error && <AuthFormMessage>{error}</AuthFormMessage>}
          <HospitalResults hospitals={sortedHospitals} isLoading={isLoading} />
          {!isLoading && !error && (hasPreviousPage || hasNextPage) && (
            <nav className="hospital-search-pagination" aria-label="Hospital result pages">
              <Button
                type="button"
                variant="secondary"
                disabled={!hasPreviousPage}
                onClick={() => changePage(currentPage - 1)}
              >
                Previous
              </Button>
              <span aria-live="polite">Page {currentPage}</span>
              <Button
                type="button"
                variant="secondary"
                disabled={!hasNextPage}
                onClick={() => changePage(currentPage + 1)}
              >
                Next
              </Button>
            </nav>
          )}
        </section>
      </div>
      {searchParams.get('q')?.trim() && (
        <DoctorSearchResults key={searchParams.get('q')} query={searchParams.get('q').trim()} />
      )}
    </div>
  );
}
