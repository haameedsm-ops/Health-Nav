import './ui.css';

export default function Card({
  title,
  subtitle,
  headerAction,
  children,
  className = '',
}) {
  const hasHeader = title || subtitle || headerAction;

  return (
    <section className={`ui-card ${className}`.trim()}>
      {hasHeader && (
        <header className="ui-card__header">
          <div>
            {title && <h2 className="ui-card__title">{title}</h2>}
            {subtitle && <p className="ui-card__subtitle">{subtitle}</p>}
          </div>
          {headerAction && <div>{headerAction}</div>}
        </header>
      )}
      <div className="ui-card__body">{children}</div>
    </section>
  );
}
