import { Link, Navigate, useLocation } from 'react-router-dom';
import useAuth from './useAuth';
import { getAuthenticatedLandingPath, hasHospitalMembership } from './routeAccess';
import AuthFormMessage from '../components/auth/AuthFormMessage';
import Spinner from '../components/ui/Spinner';

function LoadingSession() {
  return (
    <div className="auth-page" aria-live="polite">
      <Spinner label="Restoring your HealthNav session" />
      <p>Restoring your session...</p>
    </div>
  );
}

export function RequireAuthentication({ children, role }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <LoadingSession />;
  if (!user) {
    const hospitalRegistrationNotice = location.pathname === '/register/hospital'
      ? 'Sign in or create an account to apply for hospital registration. Your account will be associated with the hospital application. Hospital registration requires approval from the HealthNav Platform Admin.'
      : '';
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location, notice: hospitalRegistrationNotice || undefined }}
      />
    );
  }

  const allowed = role === 'platform_admin'
    ? user.roles?.includes('platform_admin')
    : role === 'hospital_admin'
      ? hasHospitalMembership(user)
      : role === 'doctor'
        ? user.roles?.includes('doctor')
        : role === 'patient'
          ? user.roles?.includes('patient')
          : true;

  if (!allowed) {
    const hasUnapprovedHospitalApplication = user.hospital_memberships?.some(
      (membership) =>
        membership.status === 'active' && membership.hospital_status !== 'approved',
    );
    if (role === 'hospital_admin' && hasUnapprovedHospitalApplication) {
      return <Navigate to="/hospital/application" replace />;
    }
    return (
      <main className="auth-page auth-route-denied">
        <h1>Access restricted</h1>
        <AuthFormMessage variant="info">
          This account does not have permission to access that portal.
        </AuthFormMessage>
        <Link to="/">Return to HealthNav</Link>
      </main>
    );
  }

  return children;
}

export function GuestOnlyRoute({ children }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <LoadingSession />;
  if (!user) return children;

  const requestedPath = location.state?.from;
  const destination = requestedPath
    ? `${requestedPath.pathname || '/'}${requestedPath.search || ''}${requestedPath.hash || ''}`
    : getAuthenticatedLandingPath(user);

  return <Navigate to={destination} replace state={location.state} />;
}
