import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, HeartPulse, Mail, MapPin, Phone, User, Globe } from 'lucide-react';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import useAuth from '../../auth/useAuth';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/apiErrors';
import { validateEmail, validateIndianPhone, validateWebsite } from '../../utils/formValidation';
import './auth-pages.css';

const initialForm = {
  hospitalName: '',
  hospitalType: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  contactPhone: '',
  contactEmail: '',
  website: '',
  terms: false,
};

const requiredFields = [
  ['hospitalName', 'Enter the hospital name.'],
  ['hospitalType', 'Select a hospital type.'],
  ['address', 'Enter the hospital address.'],
  ['city', 'Enter the city.'],
  ['state', 'Enter the state.'],
  ['pincode', 'Enter the pincode.'],
  ['contactPhone', 'Enter the hospital contact phone.'],
  ['contactEmail', 'Enter the hospital contact email.'],
];

export default function HospitalRegisterPage() {
  const { user, registerHospital } = useAuth();
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const updateField = (field) => (event) => {
    const value = field === 'terms' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: '' }));
    setMessage('');
  };

  const validate = () => {
    const nextErrors = {};
    for (const [field, error] of requiredFields) {
      if (!String(form[field]).trim()) nextErrors[field] = error;
    }
    if (form.contactEmail && !validateEmail(form.contactEmail)) {
      nextErrors.contactEmail = 'Enter a valid hospital email address.';
    }
    if (form.contactPhone && !validateIndianPhone(form.contactPhone)) {
      nextErrors.contactPhone = 'Enter a valid Indian mobile number.';
    }
    if (form.pincode && !/^\d{6}$/.test(form.pincode.trim())) {
      nextErrors.pincode = 'Enter a valid 6-digit Indian pincode.';
    }
    if (form.website && !validateWebsite(form.website)) {
      nextErrors.website = 'Enter a valid website URL beginning with http:// or https://.';
    }
    if (!form.terms) nextErrors.terms = 'Accept the terms to continue.';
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
      const result = await registerHospital({
        name: form.hospitalName.trim(),
        hospital_type: form.hospitalType.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        postal_code: form.pincode.trim(),
        contact_phone: form.contactPhone.trim(),
        contact_email: form.contactEmail.trim(),
        website: form.website.trim(),
      });
      setSubmitted(true);
      setMessage(`Application for ${result.application.name} was submitted. It is pending platform approval.`);
    } catch (error) {
      setErrors(getApiFieldErrors(error, {
        name: 'hospitalName',
        hospital_type: 'hospitalType',
        postal_code: 'pincode',
        contact_phone: 'contactPhone',
        contact_email: 'contactEmail',
      }));
      setMessage(getApiErrorMessage(error, 'We could not submit the hospital application. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-page auth-page--hospital">
      <div className="auth-page__intro">
        <span className="auth-page__icon"><HeartPulse size={22} aria-hidden="true" /></span>
        <p className="auth-page__eyebrow">Hospital onboarding</p>
        <h1>Register your hospital</h1>
        <p>Submit hospital details for platform review. Approval is required before public listing.</p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <fieldset className="auth-form__group" disabled={isSubmitting || submitted}>
          <legend><Building2 size={17} aria-hidden="true" /> Hospital information</legend>
          <div className="auth-form__grid">
            <Input id="hospital-name" label="Hospital name" icon={Building2} value={form.hospitalName} onChange={updateField('hospitalName')} error={errors.hospitalName} autoComplete="organization" required />
            <label className="auth-select-field">
              <span>Hospital type</span>
              <select className={`ui-input${errors.hospitalType ? ' ui-input--error' : ''}`} value={form.hospitalType} onChange={updateField('hospitalType')} aria-invalid={Boolean(errors.hospitalType) || undefined} aria-describedby={errors.hospitalType ? 'hospital-type-error' : undefined} required>
                <option value="">Select type</option>
                <option value="Multispeciality">Multispeciality</option>
                <option value="Specialty">Specialty</option>
                <option value="Community">Community</option>
                <option value="Teaching">Teaching</option>
                <option value="Government">Government</option>
                <option value="Private">Private</option>
              </select>
              {errors.hospitalType && <span id="hospital-type-error" className="auth-field-error" role="alert">{errors.hospitalType}</span>}
            </label>
            <Input id="hospital-address" label="Address" icon={MapPin} value={form.address} onChange={updateField('address')} error={errors.address} autoComplete="street-address" required />
            <Input id="hospital-city" label="City" value={form.city} onChange={updateField('city')} error={errors.city} autoComplete="address-level2" required />
            <Input id="hospital-state" label="State" value={form.state} onChange={updateField('state')} error={errors.state} autoComplete="address-level1" required />
            <Input id="hospital-pincode" label="Pincode" inputMode="numeric" maxLength={6} value={form.pincode} onChange={updateField('pincode')} error={errors.pincode} autoComplete="postal-code" required />
            <Input id="hospital-phone" label="Contact phone" type="tel" icon={Phone} placeholder="+91 98765 43210" value={form.contactPhone} onChange={updateField('contactPhone')} error={errors.contactPhone} autoComplete="tel" required />
            <Input id="hospital-email" label="Contact email" type="email" icon={Mail} value={form.contactEmail} onChange={updateField('contactEmail')} error={errors.contactEmail} autoComplete="email" required />
            <Input id="hospital-website" label="Website (optional)" type="url" icon={Globe} placeholder="https://example.org" value={form.website} onChange={updateField('website')} error={errors.website} autoComplete="url" />
          </div>
        </fieldset>

        <fieldset className="auth-form__group">
          <legend><User size={17} aria-hidden="true" /> Applicant account</legend>
          <div className="auth-applicant">
            <strong>{user.full_name}</strong>
            <span>{user.email}</span>
            <p>
              This application will be associated with your signed-in account. The backend assigns
              hospital management access only after the application is submitted; platform approval
              is still required before the hospital is publicly listed.
            </p>
          </div>
        </fieldset>

        <label className={`auth-checkbox auth-checkbox--terms${errors.terms ? ' auth-checkbox--error' : ''}`}>
          <input
            type="checkbox"
            checked={form.terms}
            onChange={updateField('terms')}
            disabled={isSubmitting || submitted}
            required
            aria-invalid={Boolean(errors.terms) || undefined}
            aria-describedby={errors.terms ? 'hospital-terms-error' : undefined}
          />
          <span>I confirm that I am authorized to submit these hospital details and accept the terms.</span>
        </label>
        {errors.terms && <span id="hospital-terms-error" className="auth-field-error" role="alert">{errors.terms}</span>}
        <AuthFormMessage variant={submitted ? 'success' : 'error'}>{message}</AuthFormMessage>
        <Button type="submit" className="auth-form__submit" isLoading={isSubmitting} disabled={submitted}>
          {submitted ? 'Application submitted' : 'Submit Hospital Registration'}
        </Button>
      </form>

      <div className="auth-page__links">
        <p>Signed in as {user.email}</p>
        <p>Looking for patient registration? <Link to="/register">Create a patient account</Link></p>
      </div>
    </div>
  );
}
