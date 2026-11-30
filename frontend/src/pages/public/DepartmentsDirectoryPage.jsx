import { useMemo, useState } from 'react';
import { Baby, Bone, Brain, HeartPulse, Search, ShieldCheck, Stethoscope } from 'lucide-react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import { mockDepartments } from '../../data/mockDepartments';
import { mockHospitals } from '../../data/mockHospitals';
import './directory-pages.css';

const departmentIcons = {
  heart: HeartPulse,
  sparkles: ShieldCheck,
  stethoscope: Stethoscope,
  brain: Brain,
  bone: Bone,
  baby: Baby,
};

export default function DepartmentsDirectoryPage() {
  const [query, setQuery] = useState('');
  const departments = useMemo(() => {
    const search = query.trim().toLowerCase();
    return mockDepartments.filter((department) =>
      `${department.name} ${department.description} ${department.specialties.join(' ')}`
        .toLowerCase()
        .includes(search),
    );
  }, [query]);

  return (
    <div className="directory-page">
      <header className="directory-page__header">
        <p className="directory-page__eyebrow">Explore care</p>
        <h1>Departments</h1>
        <p>Discover medical specialties available across fictional demo hospitals.</p>
      </header>

      <div className="department-directory-search">
        <Input
          aria-label="Search departments"
          icon={Search}
          placeholder="Search departments or specialties"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <span aria-live="polite">{departments.length} {departments.length === 1 ? 'department' : 'departments'}</span>
      </div>

      {departments.length ? (
        <section className="department-directory-grid" aria-label="Departments">
          {departments.map((department) => {
            const Icon = departmentIcons[department.icon] || Stethoscope;
            const hospitalCount = mockHospitals.filter((hospital) =>
              hospital.departments.includes(department.name),
            ).length;
            return (
              <article className="department-directory-card" key={department.slug}>
                <div className="department-directory-card__icon"><Icon size={28} aria-hidden="true" /></div>
                <h2>{department.name}</h2>
                <p>{department.description}</p>
                <div className="department-directory-card__specialties">
                  <h3>Related specialties</h3>
                  <ul>
                    {department.specialties.map((specialty) => <li key={specialty}>{specialty}</li>)}
                  </ul>
                </div>
                <p className="department-directory-card__availability">
                  Available at {hospitalCount} demo {hospitalCount === 1 ? 'hospital' : 'hospitals'}
                </p>
                <Link
                  className="ui-btn ui-btn--primary ui-btn--sm"
                  to={`/search?department=${encodeURIComponent(department.slug)}`}
                >
                  Explore Hospitals
                </Link>
              </article>
            );
          })}
        </section>
      ) : (
        <EmptyState
          icon={Search}
          title="No departments found"
          description="Try another search term to find a department or specialty."
        />
      )}
    </div>
  );
}
