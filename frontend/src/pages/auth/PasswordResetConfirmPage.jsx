import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { HeartPulse } from 'lucide-react';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import PasswordField from '../../components/auth/PasswordField';
import Button from '../../components/ui/Button';
import api from '../../services/api';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/apiErrors';
import './auth-pages.css';

export default function PasswordResetConfirmPage() {
  const { token } = useParams();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const submitLock = useRef(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitLock.current) return;
    const nextErrors = {};
    if (!newPassword) nextErrors.newPassword = 'Enter a new password.';
    if (!confirmPassword) nextErrors.confirmPassword = 'Confirm your new password.';
    if (newPassword && confirmPassword && newPassword !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    setErrors(nextErrors);
    setMessage('');
    if (Object.keys(nextErrors).length) return;

    submitLock.current = true;
    setIsSubmitting(true);
    try {
      const { data } = await api.post('/auth/password-reset/confirm/', {
        token,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setSuccess(true);
      setMessage(data.message || 'Your password has been reset.');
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
  };

  return (
    <div className="auth-page">
      <div className="auth-page__intro">
        <span className="auth-page__icon">
          <HeartPulse size={22} aria-hidden="true" />
        </span>
        <p className="auth-page__eyebrow">Password recovery</p>
        <h1>{success ? 'Password reset complete' : 'Choose a new password'}</h1>
        <p>
          {success
            ? 'You can now sign in with your new password.'
            : 'Enter and confirm your new HealthNav password.'}
        </p>
      </div>

      {success ? (
        <>
          <AuthFormMessage variant="success">{message}</AuthFormMessage>
          <Link className="ui-btn ui-btn--primary ui-btn--md auth-form__submit" to="/login">
            Return to Login
          </Link>
        </>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <PasswordField
            id="reset-new-password"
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
            id="reset-confirm-password"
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
          <Button
            type="submit"
            variant="primary"
            size="md"
            className="auth-form__submit"
            isLoading={isSubmitting}
          >
            Reset Password
          </Button>
        </form>
      )}

      <div className="auth-page__links">
        <p><Link to="/login">Back to Login</Link></p>
      </div>
    </div>
  );
}
