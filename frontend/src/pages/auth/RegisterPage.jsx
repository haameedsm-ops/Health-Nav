import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HeartPulse, Mail, Phone, User } from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import PasswordField from '../../components/auth/PasswordField';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import useAuth from '../../auth/useAuth';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/apiErrors';
import { validateEmail, validateIndianPhone, validatePassword } from '../../utils/formValidation';
import './auth-pages.css';

export default function RegisterPage() {
  const { registerPatient } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    terms: false,
  });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLock = useRef(false);

  const updateField = (field) => (event) => {
    const value = field === 'terms' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: '' }));
    setMessage('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitLock.current) return;
    const nextErrors = {};
    if (!form.fullName.trim()) nextErrors.fullName = 'Enter your full name.';
    if (!form.email.trim()) nextErrors.email = 'Enter your email address.';
    else if (!validateEmail(form.email)) nextErrors.email = 'Enter a valid email address.';
    if (!form.phone.trim()) nextErrors.phone = 'Enter your phone number.';
    else if (!validateIndianPhone(form.phone)) nextErrors.phone = 'Enter a valid Indian mobile number.';
    if (!form.password) nextErrors.password = 'Create a password.';
    else if (!validatePassword(form.password)) nextErrors.password = 'Use at least 8 characters.';
    if (!form.confirmPassword) nextErrors.confirmPassword = 'Confirm your password.';
    else if (form.password !== form.confirmPassword) nextErrors.confirmPassword = 'Passwords do not match.';
    if (!form.terms) nextErrors.terms = 'Accept the terms to continue.';
    setErrors(nextErrors);
    setMessage('');
    if (Object.keys(nextErrors).length) return;

    submitLock.current = true;
    setIsSubmitting(true);
    try {
      await registerPatient({
        full_name: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim(),
      });
      navigate('/', {
        replace: true,
        state: { notice: 'Your patient account has been created and you are signed in.' },
      });
    } catch (error) {
      setErrors(getApiFieldErrors(error, { full_name: 'fullName' }));
      setMessage(getApiErrorMessage(error, 'We could not create your account. Please try again.'));
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-page__intro">
        <span className="auth-page__icon"><HeartPulse size={22} aria-hidden="true" /></span>
        <p className="auth-page__eyebrow">Patient registration</p>
        <h1>Create your account</h1>
        <p>Join HealthNav to make your hospital discovery easier.</p>
      </div>

      <form onSubmit={handleSubmit} className="auth-form" noValidate>
        <Input
          id="patient-full-name"
          name="fullName"
          label="Full name"
          type="text"
          icon={User}
          placeholder="Your full name"
          value={form.fullName}
          onChange={updateField('fullName')}
          error={errors.fullName}
          autoComplete="name"
          required
        />
        <Input
          id="patient-email"
          name="email"
          label="Email address"
          type="email"
          icon={Mail}
          placeholder="you@example.com"
          value={form.email}
          onChange={updateField('email')}
          error={errors.email}
          autoComplete="email"
          required
        />
        <Input
          id="patient-phone"
          name="phone"
          label="Phone number"
          type="tel"
          icon={Phone}
          placeholder="+91 98765 43210"
          value={form.phone}
          onChange={updateField('phone')}
          error={errors.phone}
          autoComplete="tel"
          required
        />
        <PasswordField
          id="patient-password"
          label="Password"
          value={form.password}
          onChange={updateField('password')}
          error={errors.password}
          minLength={8}
        />
        <PasswordField
          id="patient-confirm-password"
          label="Confirm password"
          value={form.confirmPassword}
          onChange={updateField('confirmPassword')}
          error={errors.confirmPassword}
          autoComplete="new-password"
        />
        <label className={`auth-checkbox auth-checkbox--terms${errors.terms ? ' auth-checkbox--error' : ''}`}>
          <input
            type="checkbox"
            checked={form.terms}
            onChange={updateField('terms')}
            required
            aria-invalid={Boolean(errors.terms) || undefined}
            aria-describedby={errors.terms ? 'patient-terms-error' : undefined}
          />
          <span>I agree to the terms and conditions.</span>
        </label>
        {errors.terms && <span id="patient-terms-error" className="auth-field-error" role="alert">{errors.terms}</span>}
        <AuthFormMessage>{message}</AuthFormMessage>
        <Button type="submit" variant="primary" size="md" className="auth-form__submit" isLoading={isSubmitting}>
          Create patient account
        </Button>
      </form>

      <div className="auth-page__links">
        <p>Already have an account? <Link to="/login">Sign in</Link></p>
        <p>Registering as a doctor? <Link to="/register/doctor">Create a doctor account</Link></p>
        <p>Registering a hospital? <Link to="/register/hospital">Apply as a hospital</Link></p>
        <p><Link to="/register">Registration options</Link></p>
      </div>
    </div>
  );
}
