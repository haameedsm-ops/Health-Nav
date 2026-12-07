import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Save } from 'lucide-react';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavInlineLoader } from '../../components/common/HealthNavLoading';
import { ManagementNotice } from '../../components/hospital-admin/ManagementPrimitives';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/apiErrors';
import { getMyDoctorProfile, updateMyDoctorProfile } from '../../services/doctorPortalService';
import './doctor-portal-pages.css';

function languagesToText(languages) {
  if (Array.isArray(languages)) return languages.join(', ');
  if (typeof languages === 'string') return languages;
  if (languages == null) return '';
  throw new TypeError('The profile languages value must be text or a list of text values.');
}

function toForm(profile) {
  return {
    experience_years: String(profile.experience_years ?? 0),
    biography: profile.biography || '',
    languages: languagesToText(profile.languages),
    consultation_fee: profile.consultation_fee ?? '',
    currency: profile.currency || 'INR',
  };
}

export default function DoctorProfilePage() {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState({});
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);

  const loadProfile = useCallback(async (signal) => {
    let result;
    try {
      result = await getMyDoctorProfile({ signal });
    } catch (requestError) {
      if (!signal.aborted) {
        setError(getApiErrorMessage(requestError, 'Unable to load your professional profile.'));
        setLoading(false);
      }
      return;
    }

    if (signal.aborted) return;
    try {
      if (!result || typeof result !== 'object' || Array.isArray(result)) {
        throw new TypeError('The doctor profile response must be an object.');
      }
      const formData = toForm(result);
      setProfile(result);
      setForm(formData);
    } catch (dataError) {
      setError('Your profile loaded, but some information could not be displayed. Please retry or contact support.');
      console.error('Unable to map the doctor profile response to the edit form.', dataError);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  function retryProfileLoad() {
    setLoading(true);
    setError('');
    setRetry((value) => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    loadProfile(controller.signal);
    return () => controller.abort();
  }, [loadProfile, retry]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldError((current) => ({ ...current, [field]: '' }));
    setNotice('');
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    setFieldError({});
    const payload = {
      experience_years: Number(form.experience_years),
      biography: form.biography.trim(),
      languages: form.languages.split(',').map((language) => language.trim()).filter(Boolean),
      consultation_fee: form.consultation_fee.trim() || null,
      currency: form.currency.trim().toUpperCase(),
    };
    try {
      await updateMyDoctorProfile(payload);
      const refreshed = await getMyDoctorProfile();
      setProfile(refreshed);
      setForm(toForm(refreshed));
      setNotice('Your professional profile has been saved.');
    } catch (requestError) {
      const errors = getApiFieldErrors(requestError);
      if (Object.keys(errors).length) setFieldError(errors);
      else setError(getApiErrorMessage(requestError, 'Unable to save your professional profile.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="doctor-portal-page">
      <PageHeader title="Professional Profile" description="Keep the professional information used for verification and public discovery up to date." />
      <Card className="doctor-portal-page__form-card">
        {loading ? <HealthNavInlineLoader label="Loading your profile…" /> : error && !form ? (
          <div className="doctor-portal-page__error">
            <ManagementNotice variant="error">{error}</ManagementNotice>
            <Button variant="secondary" onClick={retryProfileLoad}>Try again</Button>
          </div>
        ) : form && (
          <>
            <ManagementNotice>
              Your login email is {profile.email}. Credential details are managed separately so changes can be reviewed before they affect verification.
            </ManagementNotice>
            <div className="doctor-verification__profile-summary">
              <dl>
                <div><dt>Professional name</dt><dd>{profile.display_name || 'Not provided'}</dd></div>
                <div><dt>Qualification</dt><dd>{profile.qualifications || 'Not provided'}</dd></div>
                <div><dt>Specialization</dt><dd>{profile.specialization || 'Not provided'}</dd></div>
                <div><dt>Professional category</dt><dd>{profile.professional_category || 'Not submitted'}</dd></div>
              </dl>
              <Link to="/doctor/verification">Manage professional verification</Link>
            </div>
            {error && <ManagementNotice variant="error">{error}</ManagementNotice>}
            {notice && <ManagementNotice variant="success">{notice}</ManagementNotice>}
            <form className="doctor-portal-page__form" onSubmit={submit}>
              <Input label="Years of experience" type="number" min="0" max="100" value={form.experience_years} onChange={(event) => update('experience_years', event.target.value)} error={fieldError.experience_years} required />
              <Input label="Languages (comma-separated)" value={form.languages} onChange={(event) => update('languages', event.target.value)} error={fieldError.languages} placeholder="English, Hindi" />
              <Input label="Consultation fee" type="number" min="0" step="0.01" value={form.consultation_fee} onChange={(event) => update('consultation_fee', event.target.value)} error={fieldError.consultation_fee} />
              <Input label="Fee currency (ISO code)" value={form.currency} onChange={(event) => update('currency', event.target.value)} error={fieldError.currency} maxLength={3} />
              <label className="doctor-portal-page__field doctor-portal-page__field--wide">
                <span className="ui-field__label">Professional biography</span>
                <textarea className="management-form__textarea" rows="5" maxLength="10000" value={form.biography} onChange={(event) => update('biography', event.target.value)} />
                {fieldError.biography && <span className="ui-field__error" role="alert">{fieldError.biography}</span>}
              </label>
              <div className="doctor-portal-page__form-footer">
                <Button type="submit" isLoading={saving}><Save size={16} aria-hidden="true" />Save profile</Button>
              </div>
            </form>
          </>
        )}
      </Card>
    </div>
  );
}
