import { Filter, X } from 'lucide-react';
import Button from '../ui/Button';

function FilterGroup({ title, name, options, selected, onToggle }) {
  const normalizeValue = (option) => (
    name === 'facility' ? option.toLowerCase().replaceAll(' ', '-') : option
  );
  const comparisonValue = (value) => (
    name === 'type'
      ? value.trim().replace(/\s+/g, ' ').replaceAll('-', ' ').toLowerCase()
      : value.toLowerCase()
  );
  const availableValues = new Set(options.map((option) => comparisonValue(normalizeValue(option))));
  const filterOptions = [
    ...options.map((label) => ({ label, value: normalizeValue(label) })),
    ...selected
      .filter((value) => !availableValues.has(comparisonValue(value)))
      .map((value) => ({
        label: name === 'type'
          ? value
          : value.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
        value,
      })),
  ];

  return (
    <fieldset className="hospital-filter-group">
      <legend>{title}</legend>
      {filterOptions.map(({ label, value }) => {
        const selectedValue = selected.find(
          (item) => comparisonValue(item) === comparisonValue(value),
        ) || value;
        return (
          <label className="hospital-filter-option" key={value}>
            <input
              type="checkbox"
              name={name}
              value={selectedValue}
              checked={selected.some((item) => comparisonValue(item) === comparisonValue(value))}
              onChange={() => onToggle(name, selectedValue)}
            />
            <span>{label}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

export default function HospitalFilters({
  searchParams,
  onToggle,
  onClear,
  onClose,
  mobileOpen,
  departments = [],
  facilities = [],
  types = [],
  optionsLoading = false,
  optionsError = '',
  onRetryOptions,
}) {
  return (
    <aside
      id="hospital-search-filters"
      className={`hospital-filters${mobileOpen ? ' hospital-filters--open' : ''}`}
      aria-label="Filter hospitals"
    >
      <div className="hospital-filters__heading">
        <h2><Filter size={18} aria-hidden="true" /> Filters</h2>
        <button
          type="button"
          className="hospital-filters__close"
          aria-label="Close filters"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      {optionsLoading && <p role="status">Loading hospital filter options…</p>}
      {optionsError && (
        <div className="hospital-search-page__filter-error" role="alert">
          <p>{optionsError}</p>
          <Button type="button" variant="secondary" onClick={onRetryOptions}>
            Retry filter options
          </Button>
        </div>
      )}
      <FilterGroup
        title="Departments"
        name="department"
        options={departments}
        selected={searchParams.getAll('department')}
        onToggle={onToggle}
      />
      <FilterGroup
        title="Facilities"
        name="facility"
        options={facilities}
        selected={searchParams.getAll('facility')}
        onToggle={onToggle}
      />
      <FilterGroup
        title="Hospital type"
        name="type"
        options={types}
        selected={searchParams.getAll('type')}
        onToggle={onToggle}
      />
      <Button
        variant="secondary"
        className="hospital-filters__clear"
        onClick={onClear}
      >
        Clear filters
      </Button>
    </aside>
  );
}
