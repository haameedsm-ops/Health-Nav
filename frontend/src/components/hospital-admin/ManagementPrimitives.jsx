import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import Card from '../ui/Card';
import './management-primitives.css';

export function ManagementStat({ label, value, icon: Icon, tone = 'teal' }) {
  return (
    <Card className={`management-stat management-stat--${tone}`}>
      <div className="management-stat__icon"><Icon size={19} aria-hidden="true" /></div>
      <div><span>{label}</span><strong>{value}</strong></div>
    </Card>
  );
}

export function ManagementStatus({ active, available = true }) {
  const isPositive = active ?? available;
  return <Badge variant={isPositive ? 'success' : 'neutral'}>{isPositive ? (active === undefined ? 'Available' : 'Active') : (active === undefined ? 'Unavailable' : 'Inactive')}</Badge>;
}

export function ManagementNotice({ children, variant = 'info' }) {
  return <p className={`management-notice management-notice--${variant}`} role={variant === 'error' ? 'alert' : 'status'}>{children}</p>;
}

export function ManagementActions({ label, onView, onEdit, onToggle, onDelete, active, statusLabel = 'active' }) {
  return (
    <div className="management-actions" aria-label={`Actions for ${label}`}>
      <Button variant="ghost" size="sm" onClick={onView} aria-label={`View ${label}`} title="View details">View</Button>
      <Button variant="ghost" size="sm" onClick={onEdit} aria-label={`Edit ${label}`} title="Edit">Edit</Button>
      <Button variant="ghost" size="sm" onClick={onToggle} aria-label={`${active ? 'Deactivate' : 'Activate'} ${label}`} title={`${active ? 'Deactivate' : 'Activate'} ${statusLabel}`}>{active ? 'Deactivate' : 'Activate'}</Button>
      <Button variant="ghost" size="sm" className="management-actions__delete" onClick={onDelete} aria-label={`Delete ${label}`} title={`Delete ${label}`}>Delete</Button>
    </div>
  );
}

export function ManagementDialog({ title, description, onClose, children, footer, className = '' }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const firstFocusable = dialogRef.current?.querySelector('input:not([type="file"]), select, textarea, button');
    firstFocusable?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
      )].filter((element) => element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, []);

  return (
    <div className="management-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section ref={dialogRef} className={`management-dialog ${className}`.trim()} role="dialog" aria-modal="true" aria-labelledby="management-dialog-title" tabIndex="-1">
        <header className="management-dialog__header">
          <div><h2 id="management-dialog-title">{title}</h2>{description && <p>{description}</p>}</div>
          <button type="button" className="management-dialog__close" aria-label="Close dialog" onClick={onClose}><X size={19} aria-hidden="true" /></button>
        </header>
        <div className="management-dialog__body">{children}</div>
        {footer && <footer className="management-dialog__footer">{footer}</footer>}
      </section>
    </div>
  );
}
