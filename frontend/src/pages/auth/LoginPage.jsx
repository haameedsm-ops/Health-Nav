import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { HeartPulse, Mail } from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import PasswordField from '../../components/auth/PasswordField';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import useAuth from '../../auth/useAuth';
import { getAuthenticatedLandingPath } from '../../auth/routeAccess';
import { getApiErrorMessage } from '../../services/apiErrors';
import { validateEmail } from '../../utils/formValidation';
import './auth-pages.css';

export default function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(location.state?.notice || '');
  const [forgotMessage, setForgotMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLock = useRef(false);

  const updateCredential = (field) => (event) => {
    const value = event.target.value;
    if (field === 'email') setEmail(value);
    else setPassword(value);
    setErrors((current) => ({ ...current, [field]: '' }));
    setMessage('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitLock.current) return;
    const nextErrors = {};
    if (!email.trim()) nextErrors.email = 'Enter your email address.';
    else if (!validateEmail(email)) nextErrors.email = 'Enter a valid email address.';
    if (!password) nextErrors.password = 'Enter your password.';
    setErrors(nextErrors);
    setForgotMessage('');
    if (Object.keys(nextErrors).length) {
      setMessage('');
      return;
    }

    submitLock.current = true;
    setIsSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      const requestedPath = location.state?.from;
      const destination = user.roles?.includes('patient')
        ? '/'
        : requestedPath
          ? `${requestedPath.pathname || '/'}${requestedPath.search || ''}${requestedPath.hash || ''}`
          : getAuthenticatedLandingPath(user);
      navigate(destination, { replace: true });
    } catch (error) {
      setMessage(getApiErrorMessage(error, 'We could not sign you in. Please try again.'));
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-page__intro">
        <span className="auth-page__icon"><HeartPulse size={22} aria-hidden="true" /></span>
        <p className="auth-page__eyebrow">Welcome back</p>
        <h1>Sign in to HealthNav</h1>
        <p>Access your HealthNav account and continue exploring care.</p>
      </div>

      <form onSubmit={handleSubmit} className="auth-form" noValidate>
        <Input
          id="login-email"
          name="email"
          label="Email address"
          type="email"
          icon={Mail}
          placeholder="you@example.com"
          value={email}
          onChange={updateCredential('email')}
          error={errors.email}
          autoComplete="email"
          required
        />
        <PasswordField
          id="login-password"
          label="Password"
          value={password}
          onChange={updateCredential('password')}
          error={errors.password}
          autoComplete="current-password"
        />

        <div className="auth-form__options auth-form__options--end">
          <button
            type="button"
            className="auth-text-button"
            onClick={() => navigate('/password-reset')}
          >
            Forgot password?
          </button>
        </div>

        <AuthFormMessage variant="info">{forgotMessage}</AuthFormMessage>
        <AuthFormMessage variant={message && location.state?.notice === message ? 'success' : 'error'}>{message}</AuthFormMessage>
        <Button type="submit" variant="primary" size="md" className="auth-form__submit" isLoading={isSubmitting}>
          Sign in
        </Button>
      </form>

      <div className="auth-page__links">
        <p>New to HealthNav? <Link to="/register">Get started</Link></p>
        <p>Represent a hospital? <Link to="/register/hospital">Register your hospital</Link></p>
      </div>
    </div>
  );
}
