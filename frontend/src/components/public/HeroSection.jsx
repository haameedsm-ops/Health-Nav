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

  const handleSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.append('q', query.trim());
    if (location.trim()) params.append('city', location.trim());
    if (department) params.append('department', department);
    const search = params.toString();
    navigate(search ? `/search?${search}` : '/search');
  };

  return (
    <section className="hero-section surface-card">
      <div className="flex items-center justify-between flex-wrap gap-4 mb-4">
        <Badge variant="info">Public Portal — HealthNav</Badge>
      </div>
      <h1>
        Find the Right Hospital for Your Healthcare Needs
      </h1>
      <p className="hero-section__description">
        Discover verified hospitals, doctors, specialties and transparent consultation fees in a single, easy‑to‑use platform.
      </p>
      <form onSubmit={handleSubmit} className="hero-section__form">
        <div className="hero-section__field">
          <Input
            aria-label="Hospital name or keyword"
            icon={Search}
            placeholder="Hospital name or keyword"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="hero-section__field">
          <Input
            aria-label="Location / city"
            icon={MapPin}
            placeholder="City or region"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>
        <div className="hero-section__field">
          <select
            className="ui-input"
            aria-label="Department"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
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
