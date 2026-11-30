import { useId } from 'react';
import './ui.css';

export default function Input({
  label,
  id,
  type = 'text',
  placeholder = '',
  error = '',
  disabled = false,
  icon: Icon = null,
  className = '',
  ...props
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div className={`ui-field ${className}`.trim()}>
      {label && (
        <label className="ui-field__label" htmlFor={inputId}>
          {label}
        </label>
      )}
      <div className="ui-field__control">
        {Icon && (
          <span className="ui-field__icon" aria-hidden="true">
            <Icon size={16} />
          </span>
        )}
        <input
          id={inputId}
          type={type}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={errorId}
          className={`ui-input ${Icon ? 'ui-input--with-icon' : ''} ${
            error ? 'ui-input--error' : ''
          }`.trim()}
          {...props}
        />
      </div>
      {error && (
        <span id={errorId} className="ui-field__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
