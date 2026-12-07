import Spinner from '../ui/Spinner';
import './healthnav-loading.css';

export function HealthNavButtonLoader({ label = 'Submitting' }) {
  return <Spinner size="sm" label={label} />;
}

export function HealthNavInlineLoader({ label = 'Loading' }) {
  return (
    <span className="healthnav-inline-loader">
      <Spinner size="sm" label={label} />
      <span>{label}</span>
    </span>
  );
}

export function HealthNavSkeleton({ rows = 3, variant = 'cards' }) {
  return (
    <div className={`healthnav-skeleton healthnav-skeleton--${variant}`} aria-hidden="true">
      <div className="healthnav-skeleton__heading">
        <span />
        <span />
      </div>
      <div className="healthnav-skeleton__items">
        {Array.from({ length: rows }, (_, index) => (
          <div className="healthnav-skeleton__item" key={index}>
            <span className="healthnav-skeleton__line healthnav-skeleton__line--title" />
            <span className="healthnav-skeleton__line" />
            <span className="healthnav-skeleton__line healthnav-skeleton__line--short" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function HealthNavPageLoader({ label = 'Loading page content', rows = 3, variant = 'cards' }) {
  return (
    <section className="healthnav-page-loader" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      <HealthNavSkeleton rows={rows} variant={variant} />
    </section>
  );
}