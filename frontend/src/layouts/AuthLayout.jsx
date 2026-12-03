import { Link, Outlet, useLocation } from 'react-router-dom';
import HealthNavLogo from '../components/common/HealthNavLogo';
import './layouts.css';

export default function AuthLayout() {
  const { pathname } = useLocation();
  const isWideForm = pathname.startsWith('/register');
  const isHospitalForm = pathname === '/register/hospital';

  return (
    <div className={`auth-layout${isWideForm ? ' auth-layout--long' : ''}`}>
      <div className="auth-layout__header">
        <Link to="/" className="brand-link">
          <HealthNavLogo />
        </Link>
      </div>

      <main className={`auth-layout__card${isWideForm ? ' auth-layout__card--wide' : ''}${isHospitalForm ? ' auth-layout__card--hospital' : ''}`}>
        <Outlet />
      </main>

      <div className="auth-layout__footer">
        <Link to="/">Back to Home</Link>
      </div>
    </div>
  );
}
