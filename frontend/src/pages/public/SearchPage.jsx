import { useEffect, useMemo, useState } from 'react';
import { Filter } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import Button from '../../components/ui/Button';
import DoctorCard from '../../components/public/DoctorCard';
import HospitalFilters from '../../components/public/HospitalFilters';
import HospitalResults from '../../components/public/HospitalResults';
import HospitalSearchForm from '../../components/public/HospitalSearchForm';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import { HealthNavInlineLoader } from '../../components/common/HealthNavLoading';
import { getApiErrorMessage } from '../../services/apiErrors';
import { listDoctors } from '../../services/doctorService';
import { listHospitals } from '../../services/hospitalService';
import usePublicDepartments from '../../hooks/usePublicDepartments';
import usePublicHospitalFilterOptions from '../../hooks/usePublicHospitalFilterOptions';
import './directory-pages.css';
import './search.css';

function DoctorSearchResults({ query }) {
  const [results, setResults] = useState({ key: '', doctors: [], error: '', loading: true });
  const [retryCount, setRetryCount] = useState(0);
  const requestKey = `${query}:${retryCount}`;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    listDoctors({ name: query, page_size: 3 }, { signal: controller.signal })
      .then(({ results: doctors }) => {
        if (active) setResults({ key: requestKey, doctors, error: '', loading: false });
      })
      .catch((error) => {
        if (active && !controller.signal.aborted) {
          setResults({
            key: requestKey,
            doctors: [],
            error: getApiErrorMessage(error, 'Unable to search doctor profiles.'),
            loading: false,
          });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [query, retryCount, requestKey]);

  const isLoading = results.key !== requestKey || results.loading;
  const error = results.key === requestKey ? results.error : '';
  const doctors = results.key === requestKey ? results.doctors : [];

  return (
    <section className="hospital-search-page__doctor-results" aria-label="Doctor results">
      <h2>Doctor matches</h2>
      {isLoading && <HealthNavInlineLoader label="Searching doctor profiles…" />}
      {error && (
        <>
          <AuthFormMessage>{error}</AuthFormMessage>
          <Button type="button" variant="secondary" onClick={() => setRetryCount((count) => count + 1)}>
            Retry doctor search
          </Button>
        </>
      )}
      {!isLoading && !error && doctors.length === 0 && (
        <p>No doctors matched this search.</p>
      )}
      {!isLoading && !error && doctors.length > 0 && (
        <div className="hospital-search-page__doctor-grid">
          {doctors.map((doctor) => <DoctorCard key={doctor.id} doctor={doctor} />)}
        </div>
      )}
    </section>
  );
}

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [hospitalResponse, setHospitalResponse] = useState({
    key: '',
    hospitals: [],
    count: 0,
    hasNextPage: false,
    hasPreviousPage: false,
    isLoading: true,
    error: '',
  });
  const [retryCount, setRetryCount] = useState(0);
  const { departments, error: departmentError, retry: retryDepartments } = usePublicDepartments();
  const {
    types: typeOptions,
    facilities: facilityOptions,
    isLoading: filterOptionsLoading,
    error: filterOptionsError,
    retry: retryFilterOptions,
  } = usePublicHospitalFilterOptions();
  const currentPage = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
  const searchKey = searchParams.toString();
  const requestKey = `${searchKey}:${retryCount}`;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const activeParams = new URLSearchParams(searchKey);

    const params = {
      q: activeParams.get('q') || undefined,
      city: activeParams.get('city') || undefined,
      page: currentPage,
      page_size: 100,
      ordering: activeParams.get('sort') === 'name-desc' ? '-name' : 'name',
    };
    const departments = activeParams.getAll('department');
    const facilities = activeParams.getAll('facility');
    const types = activeParams.getAll('type');
    if (departments.length) params.department = departments;
    if (facilities.length) params.facility = facilities;
    if (types.length) params.type = types;

    listHospitals(params, {
      signal: controller.signal,
      paramsSerializer: {
        serialize: (values) => {
          const query = new URLSearchParams();
          Object.entries(values).forEach(([key, value]) => {
            if (value === undefined || value === null) return;
            (Array.isArray(value) ? value : [value]).forEach((item) => {
              query.append(key, String(item));
            });
          });
          return query.toString();
        },
      },
    })
      .then((result) => {
        if (!active) return;
        setHospitalResponse({
          key: requestKey,
          hospitals: result.results,
          count: result.count,
          hasNextPage: Boolean(result.next),
          hasPreviousPage: Boolean(result.previous),
          isLoading: false,
          error: '',
        });
      })
      .catch((requestError) => {
        if (!active || controller.signal.aborted) return;
        setHospitalResponse({
          key: requestKey,
          hospitals: [],
          count: 0,
          hasNextPage: false,
          hasPreviousPage: false,
          isLoading: false,
          error: getApiErrorMessage(requestError, 'Unable to load hospitals. Please try again.'),
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [searchKey, currentPage, retryCount, requestKey]);

  const currentResponse = hospitalResponse.key === requestKey ? hospitalResponse : null;
  const hospitals = currentResponse?.hospitals || [];
  const count = currentResponse?.count || 0;
  const hasNextPage = currentResponse?.hasNextPage || false;
  const hasPreviousPage = currentResponse?.hasPreviousPage || false;
  const isLoading = !currentResponse || currentResponse.isLoading;
  const error = currentResponse?.error || '';
  const sortedHospitals = hospitals;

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

  const departmentOptions = useMemo(() => departments.map((department) => department.name), [departments]);
  const departmentNames = useMemo(
    () => new Map(departments.map((department) => [department.name.toLowerCase(), department.name])),
    [departments],
  );
  const selectedDepartmentNames = searchParams.getAll('department');
  const emptyDescription = selectedDepartmentNames.length
    ? `No hospitals currently offer ${selectedDepartmentNames.map((name) => departmentNames.get(name.toLowerCase()) || name).join(', ')}. Please check again later.`
    : 'Try another hospital name or city, or clear filters to see more hospitals.';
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
        {!isLoading && !error && (
          <p aria-live="polite">
            <strong>{count}</strong>{' '}
            {count === 1 ? 'hospital' : 'hospitals'} found
          </p>
        )}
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
          optionsLoading={filterOptionsLoading}
          optionsError={filterOptionsError}
          onRetryOptions={retryFilterOptions}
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
          {departmentError && (
            <div className="hospital-search-page__filter-error">
              <AuthFormMessage>{departmentError}</AuthFormMessage>
              <Button type="button" variant="secondary" onClick={retryDepartments}>
                Retry department options
              </Button>
            </div>
          )}
          {error ? (
            <div className="hospital-search-page__error">
              <AuthFormMessage>{error}</AuthFormMessage>
              <Button type="button" variant="secondary" onClick={() => setRetryCount((count) => count + 1)}>
                Retry hospital search
              </Button>
            </div>
          ) : (
            <HospitalResults
              hospitals={sortedHospitals}
              isLoading={isLoading}
              emptyDescription={emptyDescription}
            />
          )}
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
