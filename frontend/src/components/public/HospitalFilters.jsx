import { Filter, X } from 'lucide-react';
import Button from '../ui/Button';
import {
  hospitalDepartments,
  hospitalFacilities,
  hospitalTypes,
} from '../../data/mockHospitals';

function FilterGroup({ title, name, options, selected, onToggle }) {
  return (
    <fieldset className="hospital-filter-group">
      <legend>{title}</legend>
      {options.map((option) => {
        const value = option.toLowerCase().replaceAll(' ', '-');
        return (
          <label className="hospital-filter-option" key={value}>
            <input
              type="checkbox"
              name={name}
              value={value}
              checked={selected.includes(value)}
              onChange={() => onToggle(name, value)}
            />
            <span>{option}</span>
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
  departments = hospitalDepartments,
  facilities = hospitalFacilities,
  types = hospitalTypes,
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
