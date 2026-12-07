import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { HeartPulse } from 'lucide-react';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import PasswordField from '../../components/auth/PasswordField';
import Button from '../../components/ui/Button';
import api from '../../services/api';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/apiErrors';
import { validatePassword } from '../../utils/formValidation';
import './auth-pages.css';

export default function AccountActivationPage() {
  const { token } = useParams();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLock = useRef(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitLock.current) return;

    const nextErrors = {};
    if (!newPassword) {
      nextErrors.newPassword = 'Enter a new password.';
    } else if (!validatePassword(newPassword)) {
      nextErrors.newPassword = 'Use at least 8 characters.';
    }
    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Confirm your new password.';
    } else if (newPassword !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    setErrors(nextErrors);
    setMessage('');
    if (Object.keys(nextErrors).length) return;

    submitLock.current = true;
    setIsSubmitting(true);
    try {
      const { data } = await api.post('/auth/activate/confirm/', {
        token,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setSuccess(true);
      setMessage(data.message || 'Your account is activated. You can now sign in.');
    } catch (requestError) {
      setErrors(getApiFieldErrors(requestError, {
        token: 'token',
        new_password: 'newPassword',
        confirm_password: 'confirmPassword',
      }));
      setMessage(getApiErrorMessage(requestError));
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-page__intro">
        <span className="auth-page__icon"><HeartPulse size={22} aria-hidden="true" /></span>
        <p className="auth-page__eyebrow">Account activation</p>
        <h1>{success ? 'Account activated' : 'Create your password'}</h1>
        <p>
          {success
            ? 'Your account is ready. Sign in with the password you created.'
            : 'Create a secure password to activate your approved HealthNav account.'}
        </p>
      </div>

      {success ? (
        <>
          <AuthFormMessage variant="success">{message}</AuthFormMessage>
          <Link className="ui-btn ui-btn--primary ui-btn--md auth-form__submit" to="/login">
            Return to login
          </Link>
        </>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <PasswordField
            id="activation-new-password"
            label="New password"
            value={newPassword}
            onChange={(event) => {
              setNewPassword(event.target.value);
              setErrors((current) => ({ ...current, newPassword: '' }));
              setMessage('');
            }}
            error={errors.newPassword}
            autoComplete="new-password"
          />
          <PasswordField
            id="activation-confirm-password"
            label="Confirm password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              setErrors((current) => ({ ...current, confirmPassword: '' }));
              setMessage('');
            }}
            error={errors.confirmPassword}
            autoComplete="new-password"
          />
          {errors.token && <AuthFormMessage>{errors.token}</AuthFormMessage>}
          <AuthFormMessage>{message}</AuthFormMessage>
          <Button type="submit" variant="primary" size="md" className="auth-form__submit" isLoading={isSubmitting}>
            Activate account
          </Button>
        </form>
      )}

      <div className="auth-page__links">
        <p><Link to="/login">Back to login</Link></p>
      </div>
    </div>
  );
}
