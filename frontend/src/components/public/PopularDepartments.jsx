import { useNavigate } from 'react-router-dom';
import { HeartPulse, Bone, Brain, Baby, Stethoscope, ShieldCheck } from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';

const departments = [
  { name: 'Cardiology', slug: 'cardiology', icon: HeartPulse },
  { name: 'Orthopedics', slug: 'orthopedics', icon: Bone },
  { name: 'Neurology', slug: 'neurology', icon: Brain },
  { name: 'Pediatrics', slug: 'pediatrics', icon: Baby },
  { name: 'Dermatology', slug: 'dermatology', icon: ShieldCheck },
  { name: 'General Medicine', slug: 'general-medicine', icon: Stethoscope },
];

export default function PopularDepartments() {
  const navigate = useNavigate();

  const handleExplore = (slug) => {
    const param = encodeURIComponent(slug);
    navigate(`/search?department=${param}`);
  };

  return (
    <section className="popular-depts" style={{ padding: 'var(--space-8)' }}>
      <h2 style={{ fontSize: 'var(--text-2xl)', marginBottom: 'var(--space-4)' }}>
        Popular Departments
      </h2>
      <div className="popular-depts__grid">
        {departments.map((dept) => {
          const Icon = dept.icon;
          return (
            <Card key={dept.name} className="popular-depts__card">
              <Icon size={32} color="var(--color-primary)" aria-hidden="true" />
              <span className="popular-depts__name">
                {dept.name}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleExplore(dept.slug)}
              >
                Explore
              </Button>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
