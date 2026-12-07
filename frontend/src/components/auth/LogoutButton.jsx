import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuth from '../../auth/useAuth';
import { HealthNavButtonLoader } from '../common/HealthNavLoading';

export default function LogoutButton({ children = 'Log out', className = '', onLoggedOut }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLock = useRef(false);

  const handleLogout = async () => {
    if (submitLock.current) return;
    submitLock.current = true;
    setIsSubmitting(true);
    try {
      const result = await logout();
      onLoggedOut?.();
      navigate('/login', {
        replace: true,
        state: {
          notice: result.revoked
            ? 'You have been signed out.'
            : 'You were signed out on this browser, but the server could not revoke the refresh session. Sign in again when online.',
        },
      });
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <button
      type="button"
      className={className}
      onClick={handleLogout}
      disabled={isSubmitting}
      aria-busy={isSubmitting || undefined}
    >
      {isSubmitting && <HealthNavButtonLoader label="Signing out" />}
      {children}
    </button>
  );
}
