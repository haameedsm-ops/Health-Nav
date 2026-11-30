import './ui.css';

export default function PageHeader({
  title,
  description,
  actions,
  className = '',
}) {
  return (
    <div className={`ui-page-header ${className}`.trim()}>
      <div>
        <h1 className="ui-page-header__title">{title}</h1>
        {description && <p className="ui-page-header__desc">{description}</p>}
      </div>
      {actions && <div className="ui-page-header__actions">{actions}</div>}
    </div>
  );
}
