import { useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, FlaskConical, Search, Stethoscope } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import { HealthNavInlineLoader, HealthNavSkeleton } from '../../components/common/HealthNavLoading';
import { getApiErrorMessage } from '../../services/apiErrors';
import { listHospitals } from '../../services/hospitalService';
import { listPriceComparisons } from '../../services/comparisonService';
import './price-comparison.css';

const categories = {
  services: [
    ['consultation', 'Consultation'],
    ['emergency', 'Emergency'],
    ['surgery', 'Surgery'],
    ['therapy', 'Therapy'],
    ['other', 'Other'],
  ],
  diagnostics: [
    ['blood', 'Blood tests'],
    ['urine', 'Urine tests'],
    ['imaging', 'Imaging'],
    ['cardiology', 'Cardiology'],
    ['pathology', 'Pathology'],
    ['microbiology', 'Microbiology'],
    ['other', 'Other'],
  ],
};

function PriceResult({ item, type }) {
  const isDiagnostic = type === 'diagnostics';

  return (
    <article className="price-result">
      <div className="price-result__main">
        <div className="price-result__heading">
          <h2>{item.name}</h2>
          <span className="price-result__category">{item.category}</span>
        </div>
        {item.description && <p className="price-result__description">{item.description}</p>}
        {item.department_name && <p className="price-result__department">{item.department_name}</p>}
        {isDiagnostic && item.turnaround_time_minutes != null && (
          <p className="price-result__turnaround">
            Turnaround: {item.turnaround_time_minutes} minutes
          </p>
        )}
        <Link className="price-result__hospital" to={`/hospitals/${item.hospital_id}`}>
          {item.hospital_name}{item.city ? ` · ${item.city}` : ''}
        </Link>
      </div>
      <p className="price-result__price" aria-label="Published price">
        {item.currency} {item.price}
      </p>
    </article>
  );
}

export default function PriceComparisonPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedType = searchParams.get('type') === 'diagnostics' ? 'diagnostics' : 'services';
  const [name, setName] = useState(() => searchParams.get('name') || '');
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [hospitalId, setHospitalId] = useState('');
  const [minimumPrice, setMinimumPrice] = useState('');
  const [maximumPrice, setMaximumPrice] = useState('');
  const [ordering, setOrdering] = useState('price_asc');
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
  const [hospitals, setHospitals] = useState([]);
  const [hospitalError, setHospitalError] = useState('');
  const [hospitalRetry, setHospitalRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listHospitals({ page_size: 100 }, { signal: controller.signal })
      .then(({ results }) => {
        setHospitals(results);
        setHospitalError('');
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setHospitalError(getApiErrorMessage(error, 'Unable to load hospital filters.'));
      });
    return () => controller.abort();
  }, [hospitalRetry]);

  const filters = useMemo(() => ({
    name: name.trim(),
    category,
    city: city.trim(),
    hospital: hospitalId,
    min_price: minimumPrice,
    max_price: maximumPrice,
    ordering,
  }), [name, category, city, hospitalId, minimumPrice, maximumPrice, ordering]);
  const requestKey = JSON.stringify({ type: selectedType, ...filters, page, retryCount });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => {
      const params = Object.fromEntries(
        Object.entries({ ...filters, page }).filter(([, value]) => value !== ''),
      );
      listPriceComparisons(selectedType, params, { signal: controller.signal })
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
            error: getApiErrorMessage(error, 'Unable to load price comparisons. Please try again.'),
          });
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [filters, page, requestKey, selectedType]);

  const isLoading = response.key !== requestKey;
  const items = isLoading ? [] : response.results;
  const error = isLoading ? '' : response.error;
  const count = isLoading ? 0 : response.count;
  const Icon = selectedType === 'services' ? Stethoscope : FlaskConical;

  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  function clearFilters() {
    setName('');
    setCategory('');
    setCity('');
    setHospitalId('');
    setMinimumPrice('');
    setMaximumPrice('');
    setOrdering('price_asc');
    setPage(1);
    setSearchParams(selectedType === 'services' ? {} : { type: selectedType });
  }

  function chooseType(type) {
    const params = new URLSearchParams();
    if (type !== 'services') params.set('type', type);
    if (name.trim()) params.set('name', name.trim());
    setSearchParams(params);
    setCategory('');
    setPage(1);
  }

  return (
    <div className="price-comparison-page">
      <header className="price-comparison-page__header">
        <p className="directory-page__eyebrow">HealthNav directory</p>
        <h1>Services, diagnostics &amp; prices</h1>
        <p>Explore available offerings and compare prices published by approved hospitals.</p>
      </header>

      <div className="price-comparison-tabs" role="tablist" aria-label="Compare offering type">
        <button
          type="button"
          role="tab"
          aria-selected={selectedType === 'services'}
          className={selectedType === 'services' ? 'price-comparison-tabs__active' : ''}
          onClick={() => chooseType('services')}
        >
          <Stethoscope size={17} aria-hidden="true" /> Services
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={selectedType === 'diagnostics'}
          className={selectedType === 'diagnostics' ? 'price-comparison-tabs__active' : ''}
          onClick={() => chooseType('diagnostics')}
        >
          <FlaskConical size={17} aria-hidden="true" /> Diagnostics
        </button>
      </div>

      <section className="price-comparison-filters" aria-label="Filter price results">
        <Input
          aria-label={`Search ${selectedType} by name`}
          icon={Search}
          placeholder={`Search ${selectedType} by name`}
          value={name}
          onChange={(event) => updateFilter(setName, event.target.value)}
        />
        <select
          className="ui-input"
          aria-label="Filter by category"
          value={category}
          onChange={(event) => updateFilter(setCategory, event.target.value)}
        >
          <option value="">All categories</option>
          {categories[selectedType].map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <Input
          aria-label="Filter by city"
          placeholder="City"
          value={city}
          onChange={(event) => updateFilter(setCity, event.target.value)}
        />
        <select
          className="ui-input"
          aria-label="Filter by hospital"
          value={hospitalId}
          onChange={(event) => updateFilter(setHospitalId, event.target.value)}
        >
          <option value="">All approved hospitals</option>
          {hospitals.map((hospital) => (
            <option key={hospital.id} value={hospital.id}>{hospital.name}</option>
          ))}
        </select>
        <Input
          aria-label="Minimum price"
          type="number"
          min="0"
          step="0.01"
          placeholder="Min price"
          value={minimumPrice}
          onChange={(event) => updateFilter(setMinimumPrice, event.target.value)}
        />
        <Input
          aria-label="Maximum price"
          type="number"
          min="0"
          step="0.01"
          placeholder="Max price"
          value={maximumPrice}
          onChange={(event) => updateFilter(setMaximumPrice, event.target.value)}
        />
        <select
          className="ui-input"
          aria-label="Sort prices"
          value={ordering}
          onChange={(event) => updateFilter(setOrdering, event.target.value)}
        >
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
        </select>
        <button className="ui-btn ui-btn--secondary ui-btn--md" type="button" onClick={clearFilters}>
          Clear filters
        </button>
      </section>

      {hospitalError && (
        <div className="price-comparison-hospital-error">
          <AuthFormMessage>{hospitalError}</AuthFormMessage>
          <button
            className="ui-btn ui-btn--secondary ui-btn--sm"
            type="button"
            onClick={() => setHospitalRetry((current) => current + 1)}
          >
            Retry hospital filters
          </button>
        </div>
      )}

      <div className="price-comparison-count" aria-live="polite">
        <ArrowDownUp size={17} aria-hidden="true" />
        {isLoading ? (
          <HealthNavInlineLoader label={`Loading ${selectedType}…`} />
        ) : (
          <><strong>{count}</strong> priced {selectedType} found</>
        )}
      </div>

      {error ? (
        <div className="price-comparison-error">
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
      ) : items.length ? (
        <section className="price-comparison-results" aria-label={`${selectedType} price results`}>
          {items.map((item) => <PriceResult key={`${item.hospital_id}-${item.id}`} item={item} type={selectedType} />)}
        </section>
      ) : (
        <EmptyState
          icon={Icon}
          title={`No priced ${selectedType} found`}
          description="Try changing your filters. Only available offerings with prices published by approved hospitals can be compared."
          action={(
            <button className="ui-btn ui-btn--secondary ui-btn--md" type="button" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        />
      )}

      {!isLoading && !error && count > 0 && (
        <nav className="price-comparison-pagination" aria-label="Price result pages">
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
