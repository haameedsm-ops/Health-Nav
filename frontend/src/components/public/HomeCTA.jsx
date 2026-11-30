// Home Call‑to‑Action component – encourages hospital admins to register
import { useNavigate } from 'react-router-dom';
import Button from '../../components/ui/Button';

export default function HomeCTA() {
  const navigate = useNavigate();
  const handleClick = () => {
    navigate('/register/hospital');
  };

  return (
    <section className="home-cta" style={{ padding: 'var(--space-8)', backgroundColor: 'var(--color-primary-subtle)', textAlign: 'center' }}>
      <h2 style={{ fontSize: 'var(--text-2xl)', marginBottom: 'var(--space-4)' }}>
        Join HealthNav as a Hospital Administrator
      </h2>
      <p style={{ fontSize: 'var(--text-base)', marginBottom: 'var(--space-6)' }}>
        Register your hospital to reach patients, showcase your services, and manage your profile.
      </p>
      <Button variant="primary" size="lg" onClick={handleClick}>
        Register Your Hospital
      </Button>
    </section>
  );
}
