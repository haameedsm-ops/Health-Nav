import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuth from '../../auth/useAuth';

export default function LogoutButton({ children = 'Log out', className = '', onLoggedOut }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLogout = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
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
  };

  return (
    <button
      type="button"
      className={className}
      onClick={handleLogout}
      disabled={isSubmitting}
    >
      {children}
    </button>
  );
}
