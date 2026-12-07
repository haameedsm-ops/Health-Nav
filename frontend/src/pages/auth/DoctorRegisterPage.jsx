import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Building2, CalendarDays, GraduationCap, HeartPulse, Mail, Phone, Stethoscope, User } from 'lucide-react';
import AuthFormMessage from '../../components/auth/AuthFormMessage';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import useAuth from '../../auth/useAuth';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/apiErrors';
import { validateEmail, validateIndianPhone } from '../../utils/formValidation';
import './auth-pages.css';

const initialForm = {
  fullName: '',
  email: '',
  phone: '',
  professionalCategory: '',
  specialization: '',
  qualifications: '',
  registrationNumber: '',
  issuingCouncil: '',
  registrationDate: '',
  experienceYears: '0',
};

const professionalCategories = [
  ['modern_medicine', 'Modern medicine'],
  ['dentistry', 'Dentistry'],
  ['ayurveda', 'Ayurveda'],
  ['yoga_naturopathy', 'Yoga and naturopathy'],
  ['unani', 'Unani'],
  ['siddha', 'Siddha'],
  ['homeopathy', 'Homeopathy'],
  ['nursing', 'Nursing'],
  ['pharmacy', 'Pharmacy'],
  ['physiotherapy', 'Physiotherapy'],
  ['other_healthcare', 'Other healthcare profession'],
];

const fieldMap = {
  full_name: 'fullName',
  professional_category: 'professionalCategory',
  registration_number: 'registrationNumber',
  issuing_council: 'issuingCouncil',
  registration_document: 'registrationDocument',
  qualification_document: 'qualificationDocument',
};

export default function DoctorRegisterPage() {
  const { registerDoctor } = useAuth();
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [registrationDocument, setRegistrationDocument] = useState(null);
  const [qualificationDocument, setQualificationDocument] = useState(null);
  const [otherDocuments, setOtherDocuments] = useState([]);
  const submitLock = useRef(false);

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
    if (!form.professionalCategory) nextErrors.professionalCategory = 'Select a professional category.';
    if (!form.qualifications.trim()) nextErrors.qualifications = 'Enter your professional qualification.';
    if (!form.registrationNumber.trim()) nextErrors.registrationNumber = 'Enter your professional registration number.';
    if (!form.issuingCouncil.trim()) nextErrors.issuingCouncil = 'Enter the issuing council or registration authority.';
    if (!registrationDocument) nextErrors.registrationDocument = 'Upload your professional registration certificate.';
    if (!qualificationDocument) nextErrors.qualificationDocument = 'Upload your qualification certificate.';
    const uploadedDocuments = [registrationDocument, qualificationDocument, ...otherDocuments].filter(Boolean);
    for (const document of uploadedDocuments) {
      const extension = document.name.split('.').pop()?.toLowerCase();
      if (!['pdf', 'png', 'jpg', 'jpeg'].includes(extension)) {
        nextErrors.documents = 'Upload PDF, PNG or JPEG supporting documents only.';
        break;
      }
      if (document.size > 10 * 1024 * 1024) {
        nextErrors.documents = 'Each supporting document must be no larger than 10 MB.';
        break;
      }
    }
    const experience = Number(form.experienceYears);
    if (!Number.isInteger(experience) || experience < 0 || experience > 100) {
      nextErrors.experienceYears = 'Enter experience from 0 to 100 years.';
    }
    return nextErrors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitLock.current) return;
    const nextErrors = validate();
    setErrors(nextErrors);
    setMessage('');
    if (Object.keys(nextErrors).length) return;

    submitLock.current = true;
    setIsSubmitting(true);
    try {
      const payload = new FormData();
      payload.append('full_name', form.fullName.trim());
      payload.append('email', form.email.trim());
      payload.append('phone', form.phone.trim());
      payload.append('display_name', form.fullName.trim());
      payload.append('professional_category', form.professionalCategory);
      payload.append('specialization', form.specialization.trim());
      payload.append('qualifications', form.qualifications.trim());
      payload.append('registration_number', form.registrationNumber.trim());
      payload.append('issuing_council', form.issuingCouncil.trim());
      payload.append('registration_date', form.registrationDate);
      payload.append('experience_years', String(Number(form.experienceYears)));
      payload.append('registration_document', registrationDocument);
      payload.append('qualification_document', qualificationDocument);
      otherDocuments.forEach((document) => payload.append('other_documents', document));

      await registerDoctor(payload);
      setMessage('Your professional application was submitted. You will receive a secure activation link after approval.');
    } catch (error) {
      setErrors(getApiFieldErrors(error, fieldMap));
      setMessage(getApiErrorMessage(error, 'We could not create your doctor account. Please try again.'));
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-page__intro">
        <span className="auth-page__icon"><HeartPulse size={22} aria-hidden="true" /></span>
        <p className="auth-page__eyebrow">Doctor registration</p>
        <h1>Create your doctor account</h1>
        <p>Create your account and submit professional credentials in one registration for separate Platform Admin review. Registration does not create a hospital affiliation or verify credentials.</p>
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
        <div className="auth-doctor-registration__section">
          <p className="auth-doctor-registration__section-title">Professional credentials</p>
        </div>
        <div className="ui-field">
          <label className="ui-field__label" htmlFor="doctor-professional-category">Professional category</label>
          <select
          id="doctor-professional-category"
          name="professionalCategory"
          className={`ui-input ${errors.professionalCategory ? 'ui-input--error' : ''}`.trim()}
          value={form.professionalCategory}
          onChange={updateField('professionalCategory')}
          aria-invalid={Boolean(errors.professionalCategory) || undefined}
          required
        >
          <option value="">Select professional category</option>
          {professionalCategories.map(([value, label]) => (
            <option value={value} key={value}>{label}</option>
          ))}
          </select>
          {errors.professionalCategory && <span className="ui-field__error" role="alert">{errors.professionalCategory}</span>}
        </div>
        <div className="auth-doctor-registration__grid">
          <Input
            id="doctor-specialization"
            name="specialization"
            label="Specialization (where applicable)"
            icon={Stethoscope}
            value={form.specialization}
            onChange={updateField('specialization')}
            maxLength={150}
          />
          <Input
            id="doctor-experience"
            name="experienceYears"
            label="Years of experience"
            type="number"
            icon={Award}
            value={form.experienceYears}
            onChange={updateField('experienceYears')}
            error={errors.experienceYears}
            min="0"
            max="100"
          />
          <Input
            id="doctor-qualifications"
            name="qualifications"
            label="Professional qualifications"
            icon={GraduationCap}
            value={form.qualifications}
            onChange={updateField('qualifications')}
            error={errors.qualifications}
            maxLength={500}
            required
          />
          <Input
            id="doctor-registration-number"
            name="registrationNumber"
            label="Professional registration number"
            icon={Stethoscope}
            value={form.registrationNumber}
            onChange={updateField('registrationNumber')}
            error={errors.registrationNumber}
            maxLength={100}
            required
          />
          <Input
            id="doctor-issuing-council"
            name="issuingCouncil"
            label="Issuing council or registration authority"
            icon={Building2}
            value={form.issuingCouncil}
            onChange={updateField('issuingCouncil')}
            error={errors.issuingCouncil}
            maxLength={255}
            required
          />
          <Input
            id="doctor-registration-date"
            name="registrationDate"
            label="Registration date (optional)"
            type="date"
            icon={CalendarDays}
            value={form.registrationDate}
            onChange={updateField('registrationDate')}
          />
        </div>
        <div className="auth-doctor-registration__documents">
          <p>Supporting documents</p>
          <span>Upload PDF, PNG or JPEG files up to 10 MB each.</span>
          <Input
            id="doctor-registration-document"
            name="registrationDocument"
            label="Professional registration certificate"
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
            onChange={(event) => {
              setRegistrationDocument(event.target.files?.[0] || null);
              setErrors((current) => ({ ...current, registrationDocument: '' }));
            }}
            error={errors.registrationDocument}
            required
          />
          <Input
            id="doctor-qualification-document"
            name="qualificationDocument"
            label="Qualification certificate"
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
            onChange={(event) => {
              setQualificationDocument(event.target.files?.[0] || null);
              setErrors((current) => ({ ...current, qualificationDocument: '' }));
            }}
            error={errors.qualificationDocument}
            required
          />
          <Input
            id="doctor-other-documents"
            name="otherDocuments"
            label="Other supporting evidence (optional)"
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
            onChange={(event) => setOtherDocuments(Array.from(event.target.files || []).slice(0, 8))}
            multiple
          />
        </div>
        {errors.documents && <AuthFormMessage>{errors.documents}</AuthFormMessage>}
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
