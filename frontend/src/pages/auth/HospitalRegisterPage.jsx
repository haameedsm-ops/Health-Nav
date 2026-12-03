import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  FileCheck2,
  HeartPulse,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  User,
  Globe,
} from 'lucide-react';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import useAuth from '../../auth/useAuth';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/apiErrors';
import { validateEmail, validateIndianPhone, validateWebsite } from '../../utils/formValidation';
import './auth-pages.css';

const initialForm = {
  representativeName: '',
  accountEmail: '',
  accountPassword: '',
  representativePhone: '',
  hospitalName: '',
  hospitalType: '',
  registrationNumber: '',
  issuingAuthority: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  contactPhone: '',
  contactEmail: '',
  website: '',
  registrationDocument: null,
  terms: false,
};

const requiredFields = [
  ['hospitalName', 'Enter the hospital name.'],
  ['hospitalType', 'Select a hospital type.'],
  ['registrationNumber', 'Enter the hospital registration or licence number.'],
  ['issuingAuthority', 'Enter the issuing registration authority.'],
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
  const [submittedEmail, setSubmittedEmail] = useState('');

  const updateField = (field) => (event) => {
    const value = field === 'terms' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: '' }));
    setMessage('');
  };

  const updateDocument = (event) => {
    const registrationDocument = event.target.files?.[0] || null;
    setForm((current) => ({ ...current, registrationDocument }));
    setErrors((current) => ({ ...current, registrationDocument: '' }));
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
    if (!user) {
      if (!form.representativeName.trim()) {
        nextErrors.representativeName = 'Enter the authorized representative name.';
      }
      if (!form.accountEmail.trim() || !validateEmail(form.accountEmail)) {
        nextErrors.accountEmail = 'Enter a valid account email address.';
      }
      if (!form.accountPassword) {
        nextErrors.accountPassword = 'Create a password for the applicant account.';
      }
      if (form.representativePhone && !validateIndianPhone(form.representativePhone)) {
        nextErrors.representativePhone = 'Enter a valid Indian mobile number.';
      }
    }
    if (!form.registrationDocument) {
      nextErrors.registrationDocument = 'Upload the hospital registration or licence document.';
    } else if (!/\.(pdf|png|jpe?g)$/i.test(form.registrationDocument.name)) {
      nextErrors.registrationDocument = 'Upload a PDF, PNG, or JPEG document.';
    } else if (
      form.registrationDocument.size < 1
      || form.registrationDocument.size > 10 * 1024 * 1024
    ) {
      nextErrors.registrationDocument = 'The document must be no larger than 10 MB.';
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
      const payload = new FormData();
      if (!user) {
        payload.append('full_name', form.representativeName.trim());
        payload.append('email', form.accountEmail.trim());
        payload.append('password', form.accountPassword);
        payload.append('phone', form.representativePhone.trim());
      }
      payload.append('authorized_representative', 'true');
      payload.append('name', form.hospitalName.trim());
      payload.append('hospital_type', form.hospitalType.trim());
      payload.append('registration_number', form.registrationNumber.trim());
      payload.append('registration_type', form.issuingAuthority.trim());
      payload.append('address', form.address.trim());
      payload.append('city', form.city.trim());
      payload.append('state', form.state.trim());
      payload.append('postal_code', form.pincode.trim());
      payload.append('contact_phone', form.contactPhone.trim());
      payload.append('contact_email', form.contactEmail.trim());
      payload.append('website', form.website.trim());
      payload.append('registration_document', form.registrationDocument);

      const result = await registerHospital(payload);
      setSubmitted(true);
      setSubmittedEmail(user?.email || form.accountEmail.trim());
      setMessage(result.message || `Application for ${result.application.name} was submitted.`);
    } catch (error) {
      setErrors(getApiFieldErrors(error, {
        name: 'hospitalName',
        hospital_type: 'hospitalType',
        postal_code: 'pincode',
        contact_phone: 'contactPhone',
        contact_email: 'contactEmail',
        full_name: 'representativeName',
        email: 'accountEmail',
        phone: 'representativePhone',
        registration_number: 'registrationNumber',
        registration_type: 'issuingAuthority',
        registration_document: 'registrationDocument',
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

      {submitted ? (
        <div className="auth-applicant">
          <AuthFormMessage variant="success">{message}</AuthFormMessage>
          <p>
            {submittedEmail ? `Applicant account: ${submittedEmail}. ` : ''}
            Sign in to view the application status and respond if additional information is requested.
          </p>
          <Link className="ui-btn ui-btn--primary" to={user ? '/hospital/application' : '/login'}>
            {user ? 'View application status' : 'Sign in to continue'}
          </Link>
        </div>
      ) : (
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
            <Input id="hospital-registration-number" label="Hospital registration / licence number" value={form.registrationNumber} onChange={updateField('registrationNumber')} error={errors.registrationNumber} required />
            <Input id="hospital-issuing-authority" label="Issuing authority" value={form.issuingAuthority} onChange={updateField('issuingAuthority')} error={errors.issuingAuthority} required />
            <Input id="hospital-address" label="Address" icon={MapPin} value={form.address} onChange={updateField('address')} error={errors.address} autoComplete="street-address" required />
            <Input id="hospital-city" label="City" value={form.city} onChange={updateField('city')} error={errors.city} autoComplete="address-level2" required />
            <Input id="hospital-state" label="State" value={form.state} onChange={updateField('state')} error={errors.state} autoComplete="address-level1" required />
            <Input id="hospital-pincode" label="Pincode" inputMode="numeric" maxLength={6} value={form.pincode} onChange={updateField('pincode')} error={errors.pincode} autoComplete="postal-code" required />
            <Input id="hospital-phone" label="Contact phone" type="tel" icon={Phone} placeholder="+91 98765 43210" value={form.contactPhone} onChange={updateField('contactPhone')} error={errors.contactPhone} autoComplete="tel" required />
            <Input id="hospital-email" label="Contact email" type="email" icon={Mail} value={form.contactEmail} onChange={updateField('contactEmail')} error={errors.contactEmail} autoComplete="email" required />
            <Input id="hospital-website" label="Website (optional)" type="url" icon={Globe} placeholder="https://example.org" value={form.website} onChange={updateField('website')} error={errors.website} autoComplete="url" />
          </div>
        </fieldset>

        <fieldset className="auth-form__group" disabled={isSubmitting || submitted}>
          <legend><FileCheck2 size={17} aria-hidden="true" /> Registration evidence</legend>
          <label className="auth-select-field" htmlFor="hospital-registration-document">
            <span>Hospital registration or licence document</span>
            <input
              id="hospital-registration-document"
              className="ui-input auth-file-input"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
              onChange={updateDocument}
              aria-invalid={Boolean(errors.registrationDocument) || undefined}
              required
            />
            <small>
              PDF, PNG, or JPEG up to 10 MB. Only authorized Platform Admin reviewers can access this private document.
            </small>
            {errors.registrationDocument && (
              <span className="auth-field-error" role="alert">{errors.registrationDocument}</span>
            )}
          </label>
        </fieldset>

        <fieldset className="auth-form__group">
          <legend><User size={17} aria-hidden="true" /> Applicant account</legend>
          {user ? (
            <div className="auth-applicant">
              <strong>{user.full_name}</strong>
              <span>{user.email}</span>
              <p>
                This application will be associated with your signed-in account. Operational hospital
                access is available only after Platform Admin approval.
              </p>
            </div>
          ) : (
            <div className="auth-form__grid">
              <Input id="representative-name" label="Authorized representative name" icon={User} value={form.representativeName} onChange={updateField('representativeName')} error={errors.representativeName} autoComplete="name" required />
              <Input id="representative-email" label="Account email" type="email" icon={Mail} value={form.accountEmail} onChange={updateField('accountEmail')} error={errors.accountEmail} autoComplete="email" required />
              <Input id="representative-password" label="Create password" type="password" icon={LockKeyhole} value={form.accountPassword} onChange={updateField('accountPassword')} error={errors.accountPassword} autoComplete="new-password" required />
              <Input id="representative-phone" label="Representative phone (optional)" type="tel" icon={Phone} value={form.representativePhone} onChange={updateField('representativePhone')} error={errors.representativePhone} autoComplete="tel" />
            </div>
          )}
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
      )}

      <div className="auth-page__links">
        {user && <p>Signed in as {user.email}</p>}
        <p>Already have an account? <Link to="/login">Sign in</Link></p>
        <p>Looking for another registration option? <Link to="/register">Choose an account type</Link></p>
      </div>
    </div>
  );
}
