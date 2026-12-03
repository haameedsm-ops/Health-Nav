import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MapPin } from 'lucide-react';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';

export default function HeroSection() {
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState('');
  const [department, setDepartment] = useState('');
  const navigate = useNavigate();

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
            <option value="cardiology">Cardiology</option>
            <option value="orthopedics">Orthopedics</option>
            <option value="neurology">Neurology</option>
            <option value="pediatrics">Pediatrics</option>
            <option value="dermatology">Dermatology</option>
            <option value="general-medicine">General Medicine</option>
          </select>
        </div>
        <Button className="hero-section__submit" type="submit" variant="primary" size="lg">
          Search Hospitals
        </Button>
      </form>
    </section>
  );
}
