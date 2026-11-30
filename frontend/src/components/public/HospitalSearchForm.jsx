import { useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { hospitalDepartments } from '../../data/mockHospitals';

export default function HospitalSearchForm({ departments = hospitalDepartments }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [name, setName] = useState(searchParams.get('q') || '');
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [department, setDepartment] = useState(
    searchParams.getAll('department')[0] || '',
  );

  const handleSubmit = (event) => {
    event.preventDefault();
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('q');
    nextParams.delete('city');
    nextParams.delete('department');
    nextParams.delete('page');
    if (name.trim()) nextParams.set('q', name.trim());
    if (city.trim()) nextParams.set('city', city.trim());
    if (department) nextParams.append('department', department);
    setSearchParams(nextParams);
  };

  return (
    <form className="hospital-search-form" onSubmit={handleSubmit}>
      <Input
        aria-label="Hospital name"
        icon={Search}
        placeholder="Hospital name"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Input
        aria-label="City or location"
        icon={MapPin}
        placeholder="City or location"
        value={city}
        onChange={(event) => setCity(event.target.value)}
      />
      <select
        className="ui-input"
        aria-label="Department"
        value={department}
        onChange={(event) => setDepartment(event.target.value)}
      >
        <option value="">All departments</option>
        {departments.map((item) => (
          <option key={item} value={item.toLowerCase().replaceAll(' ', '-')}>
            {item}
          </option>
        ))}
      </select>
      <Button type="submit">
        <Search size={16} aria-hidden="true" />
        Search
      </Button>
    </form>
  );
}
