import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartPulse, Mail } from 'lucide-react';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import api from '../../services/api';
import { getApiErrorMessage } from '../../services/apiErrors';
import { validateEmail } from '../../utils/formValidation';
import './auth-pages.css';

export default function PasswordResetRequestPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLock = useRef(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitLock.current) return;
    setMessage('');
    if (!email.trim()) {
      setError('Enter your email address.');
      return;
    }
    if (!validateEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }

    setError('');
  submitLock.current = true;
    setIsSubmitting(true);
    try {
      const { data } = await api.post('/auth/password-reset/request/', {
        email: email.trim(),
      });
      setMessage(
        data.message ||
          'If an account exists for this email, password reset instructions will be sent.',
      );
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-page__intro">
        <span className="auth-page__icon">
          <HeartPulse size={22} aria-hidden="true" />
        </span>
        <p className="auth-page__eyebrow">Password recovery</p>
        <h1>Reset your password</h1>
        <p>Enter your account email to request password reset instructions.</p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <Input
          id="reset-email"
          name="email"
          label="Email address"
          type="email"
          icon={Mail}
          placeholder="you@example.com"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setError('');
            setMessage('');
          }}
          error={error}
          autoComplete="email"
          required
        />
        <AuthFormMessage variant="success">{message}</AuthFormMessage>
        <Button
          type="submit"
          variant="primary"
          size="md"
          className="auth-form__submit"
          isLoading={isSubmitting}
        >
          Send Reset Link
        </Button>
      </form>

      <div className="auth-page__links">
        <p><Link to="/login">Back to Login</Link></p>
      </div>
    </div>
  );
}
