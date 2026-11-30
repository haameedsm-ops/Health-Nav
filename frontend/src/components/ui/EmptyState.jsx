import './ui.css';

export default function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = '',
}) {
  return (
    <div className={`ui-empty ${className}`.trim()}>
      {Icon && (
        <span className="ui-empty__icon" aria-hidden="true">
          <Icon size={36} />
        </span>
      )}
      {title && <h3 className="ui-empty__title">{title}</h3>}
      {description && <p className="ui-empty__desc">{description}</p>}
      {action && <div className="ui-empty__action">{action}</div>}
    </div>
  );
}
