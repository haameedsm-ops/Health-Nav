import { HealthNavButtonLoader } from '../common/HealthNavLoading';
import './ui.css';

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  disabled = false,
  isLoading = false,
  className = '',
  ...props
}) {
  const classes = `ui-btn ui-btn--${variant} ui-btn--${size} ${className}`.trim();

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading && <HealthNavButtonLoader />}
      {children}
    </button>
  );
}
