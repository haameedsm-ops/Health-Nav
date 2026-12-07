import { Link, useNavigate } from 'react-router-dom';
import {
  HeartPulse,
  Bone,
  Brain,
  Baby,
  Stethoscope,
  ShieldCheck,
  Building2,
  UsersRound,
  Layers,
  ArrowUpRight,
} from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import { HealthNavInlineLoader } from '../../components/common/HealthNavLoading';
import usePublicDepartments from '../../hooks/usePublicDepartments';
import { getDepartmentPresentation } from '../../data/departmentPresentation';

const departmentIcons = {
  heart: HeartPulse,
  sparkles: ShieldCheck,
  stethoscope: Stethoscope,
  brain: Brain,
  bone: Bone,
  baby: Baby,
};

const exploreLinks = [
  { to: '/search', label: 'Hospitals', description: 'Find care near you', icon: Building2 },
  { to: '/doctors', label: 'Doctors', description: 'Meet healthcare professionals', icon: UsersRound },
  { to: '/departments', label: 'Departments', description: 'Browse areas of care', icon: Layers },
];

export default function PopularDepartments() {
  const navigate = useNavigate();
  const { departments, isLoading, error, retry } = usePublicDepartments();

  const handleExplore = (departmentName) => {
    const param = encodeURIComponent(departmentName);
    navigate(`/search?department=${param}`);
  };

  return (
    <section className="popular-depts homepage-section">
      <div className="homepage-section__heading">
        <p className="homepage-section__eyebrow">Explore HealthNav</p>
        <h2>Explore Hospitals, Doctors and Departments</h2>
        <p>Start with the care, specialist or service you are looking for.</p>
      </div>
      <div className="popular-depts__explore-grid">
        {exploreLinks.map(({ to, label, description, icon: Icon }) => (
          <Link className="popular-depts__explore-link" key={to} to={to}>
            <Card className="popular-depts__explore-card">
              <span className="popular-depts__explore-icon"><Icon size={22} aria-hidden="true" /></span>
              <span className="popular-depts__explore-copy">
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
              <ArrowUpRight size={18} aria-hidden="true" />
            </Card>
          </Link>
        ))}
      </div>
      <h3 className="popular-depts__subheading">Browse popular departments</h3>
      {isLoading && <HealthNavInlineLoader label="Loading departments" />}
      {error && (
        <div className="popular-depts__department-error">
          <AuthFormMessage>{error}</AuthFormMessage>
          <Button variant="secondary" size="sm" onClick={retry}>Retry departments</Button>
        </div>
      )}
      {!isLoading && !error && departments.length === 0 && (
        <p>No departments are currently available at approved hospitals.</p>
      )}
      {!isLoading && !error && departments.length > 0 && (
        <div className="popular-depts__grid">
        {departments.slice(0, 6).map((dept) => {
          const presentation = getDepartmentPresentation(dept.name);
          const Icon = departmentIcons[presentation.icon] || Stethoscope;
          return (
            <Card key={dept.slug} className="popular-depts__card">
              <Icon size={32} color="var(--color-primary)" aria-hidden="true" />
              <span className="popular-depts__name">
                {dept.name}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleExplore(dept.name)}
              >
                Explore
              </Button>
            </Card>
          );
        })}
        </div>
      )}
    </section>
  );
}
