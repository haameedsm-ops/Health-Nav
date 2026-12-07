import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MapPin } from 'lucide-react';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import usePublicDepartments from '../../hooks/usePublicDepartments';

export default function HeroSection() {
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState('');
  const [department, setDepartment] = useState('');
  const navigate = useNavigate();
  const { departments, error, retry } = usePublicDepartments();

  const handleSubmit = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.append('q', query.trim());
    if (location.trim()) params.append('city', location.trim());
    if (department) params.append('department', department);
    const search = params.toString();
    navigate(search ? `/search?${search}` : '/search');
  };

  return (
    <section className="hero-section surface-card">
      <Badge variant="info">Public Portal — HealthNav</Badge>
      <h1>Find a Hospital for Your Healthcare Needs</h1>
      <p className="hero-section__description">
        Search hospitals by name, location or department, then explore available care information.
      </p>
      <form onSubmit={handleSubmit} className="hero-section__form">
        <div className="hero-section__field">
          <Input
            aria-label="Hospital name or keyword"
            icon={Search}
            placeholder="Hospital name or keyword"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="hero-section__field">
          <Input
            aria-label="Location / city"
            icon={MapPin}
            placeholder="City or region"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
          />
        </div>
        <div className="hero-section__field">
          <select
            className="ui-input"
            aria-label="Department"
            value={department}
            onChange={(event) => setDepartment(event.target.value)}
          >
            <option value="">All Departments</option>
            {departments.map((item) => (
              <option key={item.slug} value={item.name}>{item.name}</option>
            ))}
          </select>
        </div>
        {error && (
          <div className="hero-section__department-error">
            <AuthFormMessage>{error}</AuthFormMessage>
            <Button type="button" variant="secondary" size="sm" onClick={retry}>
              Retry departments
            </Button>
          </div>
        )}
        <Button className="hero-section__submit" type="submit" variant="primary" size="lg">
          Search Hospitals
        </Button>
      </form>
    </section>
  );
}
