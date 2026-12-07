import { useMemo, useState } from 'react';
import { Baby, Bone, Brain, HeartPulse, Search, ShieldCheck, Stethoscope } from 'lucide-react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import { HealthNavPageLoader } from '../../components/common/HealthNavLoading';
import usePublicDepartments from '../../hooks/usePublicDepartments';
import { getDepartmentPresentation } from '../../data/departmentPresentation';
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
  const { departments, isLoading, error, retry } = usePublicDepartments();

  const filteredDepartments = useMemo(() => {
    const search = query.trim().toLowerCase();
    return departments.filter((department) => {
      const presentation = getDepartmentPresentation(department.name);
      return `${department.name} ${presentation.description} ${presentation.specialties.join(' ')}`
        .toLowerCase()
        .includes(search);
    });
  }, [departments, query]);

  return (
    <div className="directory-page">
      <header className="directory-page__header">
        <p className="directory-page__eyebrow">Explore care</p>
        <h1>Departments</h1>
        <p>Discover medical specialties and explore hospitals offering each department.</p>
      </header>

      <div className="department-directory-search">
        <Input
          aria-label="Search departments"
          icon={Search}
          placeholder="Search departments or specialties"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <span aria-live="polite">
          {!isLoading && !error && (
            <>{filteredDepartments.length} {filteredDepartments.length === 1 ? 'department' : 'departments'}</>
          )}
        </span>
      </div>

      {isLoading ? (
        <HealthNavPageLoader label="Loading departments" rows={3} />
      ) : error ? (
        <div className="department-directory-error">
          <AuthFormMessage>{error}</AuthFormMessage>
          <button className="ui-btn ui-btn--secondary ui-btn--md" type="button" onClick={retry}>
            Retry departments
          </button>
        </div>
      ) : filteredDepartments.length ? (
        <section className="department-directory-grid" aria-label="Departments">
          {filteredDepartments.map((department) => {
            const presentation = getDepartmentPresentation(department.name);
            const Icon = departmentIcons[presentation.icon] || Stethoscope;
            return (
              <article className="department-directory-card" key={department.slug}>
                <div className="department-directory-card__icon"><Icon size={28} aria-hidden="true" /></div>
                <h2>{department.name}</h2>
                <p>{presentation.description}</p>
                {!!presentation.specialties.length && (
                  <div className="department-directory-card__specialties">
                    <h3>Related specialties</h3>
                    <ul>
                      {presentation.specialties.map((specialty) => <li key={specialty}>{specialty}</li>)}
                    </ul>
                  </div>
                )}
                <p className="department-directory-card__availability">
                  Available at {department.hospital_count} {department.hospital_count === 1 ? 'hospital' : 'hospitals'}
                </p>
                <Link
                  className="ui-btn ui-btn--primary ui-btn--sm"
                  to={`/search?department=${encodeURIComponent(department.name)}`}
                >
                  Explore Hospitals
                </Link>
              </article>
            );
          })}
        </section>
      ) : filteredDepartments.length === 0 && departments.length > 0 ? (
        <EmptyState
          icon={Search}
          title="No departments found"
          description="Try another search term to find a department or specialty."
        />
      ) : (
        <EmptyState
          icon={Search}
          title="No departments available"
          description="There are no departments at publicly eligible hospitals right now."
        />
      )}
    </div>
  );
}
