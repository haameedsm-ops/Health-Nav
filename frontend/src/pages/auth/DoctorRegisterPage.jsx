import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HeartPulse, Mail, Phone, User } from 'lucide-react';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import PasswordField from '../../components/auth/PasswordField';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import useAuth from '../../auth/useAuth';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/apiErrors';
import { validateEmail, validateIndianPhone, validatePassword } from '../../utils/formValidation';
import './auth-pages.css';

const initialForm = {
  fullName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
};

const fieldMap = {
  full_name: 'fullName',
};

export default function DoctorRegisterPage() {
  const { registerDoctor } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: '' }));
    setMessage('');
  };

  const validate = () => {
    const nextErrors = {};
    if (!form.fullName.trim()) nextErrors.fullName = 'Enter your full name.';
    if (!form.email.trim()) nextErrors.email = 'Enter your email address.';
    else if (!validateEmail(form.email)) nextErrors.email = 'Enter a valid email address.';
    if (form.phone.trim() && !validateIndianPhone(form.phone)) {
      nextErrors.phone = 'Enter a valid Indian mobile number.';
    }
    if (!form.password) nextErrors.password = 'Create a password.';
    else if (!validatePassword(form.password)) nextErrors.password = 'Use at least 8 characters.';
    if (!form.confirmPassword) nextErrors.confirmPassword = 'Confirm your password.';
    else if (form.password !== form.confirmPassword) nextErrors.confirmPassword = 'Passwords do not match.';
    return nextErrors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);
    setMessage('');
    if (Object.keys(nextErrors).length) return;

    setIsSubmitting(true);
    try {
      await registerDoctor({
        full_name: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
      });
      navigate('/doctor/dashboard', { replace: true });
    } catch (error) {
      setErrors(getApiFieldErrors(error, fieldMap));
      setMessage(getApiErrorMessage(error, 'We could not create your doctor account. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-page__intro">
        <span className="auth-page__icon"><HeartPulse size={22} aria-hidden="true" /></span>
        <p className="auth-page__eyebrow">Doctor registration</p>
        <h1>Create your doctor account</h1>
        <p>Create your account first, then submit professional credentials for separate review. Registration does not create a hospital affiliation or verify credentials.</p>
      </div>

      <form onSubmit={handleSubmit} className="auth-form" noValidate>
        <Input
          id="doctor-full-name"
          name="fullName"
          label="Full name"
          icon={User}
          value={form.fullName}
          onChange={updateField('fullName')}
          error={errors.fullName}
          autoComplete="name"
          maxLength={200}
          required
        />
        <Input
          id="doctor-email"
          name="email"
          label="Email address"
          type="email"
          icon={Mail}
          value={form.email}
          onChange={updateField('email')}
          error={errors.email}
          autoComplete="email"
          maxLength={254}
          required
        />
        <Input
          id="doctor-phone"
          name="phone"
          label="Phone number (optional)"
          type="tel"
          icon={Phone}
          placeholder="+91 98765 43210"
          value={form.phone}
          onChange={updateField('phone')}
          error={errors.phone}
          autoComplete="tel"
          maxLength={20}
        />
        <PasswordField
          id="doctor-password"
          label="Password"
          value={form.password}
          onChange={updateField('password')}
          error={errors.password}
          minLength={8}
        />
        <PasswordField
          id="doctor-confirm-password"
          label="Confirm password"
          value={form.confirmPassword}
          onChange={updateField('confirmPassword')}
          error={errors.confirmPassword}
          autoComplete="new-password"
        />
        <AuthFormMessage>{message}</AuthFormMessage>
        <Button type="submit" variant="primary" size="md" className="auth-form__submit" isLoading={isSubmitting}>
          Create doctor account
        </Button>
      </form>

      <div className="auth-page__links">
        <p>Already have an account? <Link to="/login">Sign in</Link></p>
        <p>Looking for another account type? <Link to="/register">Registration options</Link></p>
      </div>
    </div>
  );
}
