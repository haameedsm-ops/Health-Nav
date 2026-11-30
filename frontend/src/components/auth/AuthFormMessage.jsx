export default function AuthFormMessage({ children, variant = 'error' }) {
  if (!children) return null;

  return (
    <p
      className={`auth-form-message auth-form-message--${variant}`}
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
    >
      {children}
    </p>
  );
}
