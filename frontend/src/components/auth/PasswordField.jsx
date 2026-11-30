import { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import Input from '../ui/Input';

export default function PasswordField({
  id,
  label = 'Password',
  value,
  onChange,
  error,
  autoComplete = 'new-password',
  minLength,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="auth-password-field">
      <Input
        id={id}
        label={label}
        name={id}
        type={visible ? 'text' : 'password'}
        icon={Lock}
        placeholder={label === 'Confirm password' ? 'Re-enter your password' : 'Enter your password'}
        value={value}
        onChange={onChange}
        error={error}
        autoComplete={autoComplete}
        minLength={minLength}
        required
      />
      <button
        type="button"
        className="auth-password-field__toggle"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}
