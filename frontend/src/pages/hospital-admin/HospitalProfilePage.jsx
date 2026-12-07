import { useCallback, useEffect, useMemo, useState } from 'react';
import { MapPin, Save, ShieldCheck } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavPageLoader } from '../../components/common/HealthNavLoading';
import useHospitalAdmin from '../../context/useHospitalAdmin';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/apiErrors';
import { getHospitalProfile, updateHospitalProfile } from '../../services/hospitalAdminService';
import './hospital-profile.css';

const profileFields = [
  ['name', 'Hospital name', 'text'],
  ['hospital_type', 'Hospital type', 'text'],
  ['registration_number', 'Registration number', 'text'],
  ['registration_type', 'Registration type', 'text'],
  ['established_year', 'Established year', 'number'],
  ['description', 'About the hospital', 'textarea'],
  ['contact_phone', 'Contact phone', 'tel'],
  ['contact_email', 'Contact email', 'email'],
  ['website', 'Website', 'url'],
  ['address', 'Street address', 'text'],
  ['city', 'City', 'text'],
  ['state', 'State', 'text'],
  ['postal_code', 'Postal code', 'text'],
  ['latitude', 'Latitude', 'number'],
  ['longitude', 'Longitude', 'number'],
  ['total_beds', 'Total beds', 'number'],
  ['opening_time', 'Opening time', 'time'],
  ['closing_time', 'Closing time', 'time'],
];

const requiredFields = new Set([
  'name',
  'hospital_type',
  'contact_phone',
  'contact_email',
  'city',
  'state',
  'postal_code',
]);

function toDraft(profile) {
  return Object.fromEntries(profileFields.map(([name, , type]) => {
    let value = profile?.[name];
    if (value == null) value = '';
    if (type === 'time' && typeof value === 'string') value = value.slice(0, 5);
    if (typeof value !== 'string') value = String(value);
    return [name, value];
  }).concat([
    ['emergency_available', Boolean(profile?.emergency_available)],
    ['available_24_hours', Boolean(profile?.available_24_hours)],
    ['status', profile?.status || 'unknown'],
  ]));
}

function validateProfile(draft, savedDraft) {
  const errors = {};
  for (const [field, label] of [
    ['name', 'Hospital name'],
    ['hospital_type', 'Hospital type'],
    ['contact_phone', 'Contact phone'],
    ['contact_email', 'Contact email'],
    ['city', 'City'],
    ['state', 'State'],
    ['postal_code', 'Postal code'],
  ]) {
    if (!draft[field].trim()) errors[field] = `${label} is required.`;
  }
  if (draft.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(draft.contact_email.trim())) {
    errors.contact_email = 'Enter a valid email address.';
  }
  if (draft.contact_phone) {
    const digits = draft.contact_phone.replace(/\D/g, '');
    const nationalNumber = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
    if (!/^[6-9]\d{9}$/.test(nationalNumber)) errors.contact_phone = 'Enter a valid 10-digit Indian phone number.';
  }
  if (draft.postal_code && !/^\d{6}$/.test(draft.postal_code.trim())) {
    errors.postal_code = 'Enter a valid 6-digit postal code.';
  }
  if (draft.established_year) {
    const year = Number(draft.established_year);
    if (!Number.isInteger(year) || year < 1800 || year > new Date().getFullYear()) {
      errors.established_year = 'Enter a valid established year.';
    }
  }
  if (draft.total_beds && (!Number.isInteger(Number(draft.total_beds)) || Number(draft.total_beds) < 1)) {
    errors.total_beds = 'Enter a whole number greater than zero.';
  }
  if (draft.website.trim()) {
    try {
      const url = new URL(draft.website);
      if (!['http:', 'https:'].includes(url.protocol)) errors.website = 'Enter a valid HTTP or HTTPS website URL.';
    } catch {
      errors.website = 'Enter a valid HTTP or HTTPS website URL.';
    }
  }
  const hasLatitude = Boolean(draft.latitude.trim());
  const hasLongitude = Boolean(draft.longitude.trim());
  if (hasLatitude !== hasLongitude) {
    errors.latitude = 'Enter both coordinates, or leave both blank.';
    errors.longitude = 'Enter both coordinates, or leave both blank.';
  } else if (hasLatitude) {
    const latitude = Number(draft.latitude);
    const longitude = Number(draft.longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) errors.latitude = 'Latitude must be between -90 and 90.';
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) errors.longitude = 'Longitude must be between -180 and 180.';
  }
  const operatingHoursChanged = draft.available_24_hours !== savedDraft.available_24_hours
    || draft.opening_time !== savedDraft.opening_time
    || draft.closing_time !== savedDraft.closing_time;
  if (operatingHoursChanged && !draft.available_24_hours && (!draft.opening_time || !draft.closing_time)) {
    errors.opening_time = 'Provide both operating hours, or enable 24/7 availability.';
    errors.closing_time = 'Provide both operating hours, or enable 24/7 availability.';
  }
  return errors;
}

function toPayload(draft, savedDraft) {
  const payload = {};
  for (const [name, , type] of profileFields) {
    if (draft[name] === savedDraft[name]) continue;
    const value = draft[name].trim();
    if (['registration_number', 'established_year', 'latitude', 'longitude', 'total_beds', 'opening_time', 'closing_time'].includes(name)) {
      payload[name] = value === '' ? null : value;
    } else {
      payload[name] = value;
    }
    if (type === 'number' && payload[name] !== null) payload[name] = Number(payload[name]);
  }
  for (const name of ['emergency_available', 'available_24_hours']) {
    if (draft[name] !== savedDraft[name]) payload[name] = draft[name];
  }
  if ('latitude' in payload || 'longitude' in payload) {
    payload.latitude = draft.latitude.trim() ? Number(draft.latitude) : null;
    payload.longitude = draft.longitude.trim() ? Number(draft.longitude) : null;
  }
  return payload;
}

export default function HospitalProfilePage() {
  const { hospitalId } = useHospitalAdmin();
  const [savedDraft, setSavedDraft] = useState(null);
  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadProfile = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const profile = await getHospitalProfile(hospitalId, { signal });
      if (!signal?.aborted) {
        const nextDraft = toDraft(profile);
        setSavedDraft(nextDraft);
        setDraft(nextDraft);
      }
    } catch (requestError) {
      if (!signal?.aborted) setError(getApiErrorMessage(requestError, 'Hospital profile could not be loaded.'));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [hospitalId]);

  useEffect(() => {
    const controller = new AbortController();
    loadProfile(controller.signal);
    return () => controller.abort();
  }, [loadProfile]);

  const isDirty = useMemo(
    () => Boolean(draft && savedDraft && JSON.stringify(draft) !== JSON.stringify(savedDraft)),
    [draft, savedDraft],
  );
  function updateField(event) {
    const { name, value, checked, type } = event.target;
    setDraft((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
    setErrors((current) => ({ ...current, [name]: '' }));
    setMessage('');
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const nextErrors = validateProfile(draft, savedDraft);
    setErrors(nextErrors);
    setMessage('');
    if (Object.keys(nextErrors).length) return;
    const payload = toPayload(draft, savedDraft);
    if (!Object.keys(payload).length) {
      setMessage('There are no profile changes to save.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const profile = await updateHospitalProfile(hospitalId, payload);
      const nextDraft = toDraft(profile);
      setDraft(nextDraft);
      setSavedDraft(nextDraft);
      setMessage('Hospital profile saved.');
    } catch (requestError) {
      setErrors(getApiFieldErrors(requestError));
      setError(getApiErrorMessage(requestError, 'Hospital profile could not be saved.'));
    } finally {
      setSaving(false);
    }
  }

  function discardChanges() {
    if (isDirty && !window.confirm('Discard your unsaved hospital profile changes?')) return;
    setDraft(savedDraft);
    setErrors({});
    setError('');
    setMessage('Unsaved changes were discarded.');
  }

  if (loading) {
    return <HealthNavPageLoader label="Loading hospital profile" rows={3} />;
  }

  if (!draft) {
    return (
      <div className="hospital-profile">
        <PageHeader title="Hospital Profile" description="Manage the persisted hospital profile." />
        {error && <div className="hospital-profile__notice hospital-profile__notice--error" role="alert">{error}</div>}
        <Button onClick={() => loadProfile()}>Retry</Button>
      </div>
    );
  }

  function renderField(name, label, type, options = {}) {
    const errorText = errors[name];
    if (type === 'textarea') {
      return (
        <div className={`hospital-profile__field ${options.wide ? 'hospital-profile__field--wide' : ''}`.trim()} key={name}>
          <label className="ui-field__label" htmlFor={`profile-${name}`}>{label}{requiredFields.has(name) && <span aria-hidden="true"> *</span>}</label>
          <textarea
            id={`profile-${name}`}
            name={name}
            className={`hospital-profile__textarea ${errorText ? 'has-error' : ''}`.trim()}
            rows={4}
            value={draft[name]}
            onChange={updateField}
            aria-invalid={Boolean(errorText) || undefined}
          />
          {errorText && <span className="ui-field__error" role="alert">{errorText}</span>}
        </div>
      );
    }
    return (
      <div className={`hospital-profile__field ${options.wide ? 'hospital-profile__field--wide' : ''}`.trim()} key={name}>
        <Input
          id={`profile-${name}`}
          name={name}
          label={<>{label}{requiredFields.has(name) && <span aria-hidden="true"> *</span>}</>}
          type={type}
          value={draft[name]}
          onChange={updateField}
          error={errorText}
          required={requiredFields.has(name)}
          readOnly={options.readOnly}
          min={name === 'established_year' ? 1800 : name === 'total_beds' ? 1 : undefined}
          max={name === 'established_year' ? new Date().getFullYear() : undefined}
          step={name === 'latitude' || name === 'longitude' ? 'any' : undefined}
        />
      </div>
    );
  }

  return (
    <div className="hospital-profile">
      <PageHeader
        title="Hospital Profile"
        description="Edit the information saved for your hospital."
        actions={<Badge variant={draft.status === 'approved' ? 'success' : 'warning'}>{draft.status}</Badge>}
        className="hospital-profile__page-header"
      />
      {error && <div className="hospital-profile__notice hospital-profile__notice--error" role="alert"><ShieldCheck size={18} aria-hidden="true" /><p>{error}</p></div>}
      {message && <div className="hospital-profile__notice hospital-profile__notice--success" role="status"><ShieldCheck size={18} aria-hidden="true" /><p>{message}</p></div>}
      <form className="hospital-profile__form" onSubmit={submit} noValidate>
        <div className="hospital-profile__grid">
          <Card title="Basic information" subtitle="Registration identifiers are verified and cannot be changed here." className="hospital-profile__section">
            <div className="hospital-profile__fields">
              {renderField('name', 'Hospital name', 'text')}
              {renderField('hospital_type', 'Hospital type', 'text')}
              {renderField('established_year', 'Established year', 'number')}
              {renderField('registration_number', 'Registration number', 'text', { readOnly: true })}
              {renderField('registration_type', 'Registration type', 'text', { readOnly: true })}
              {renderField('description', 'About the hospital', 'textarea', { wide: true })}
            </div>
          </Card>
          <Card title="Contact information" subtitle="Public-facing contact details." className="hospital-profile__section">
            <div className="hospital-profile__fields">
              {renderField('contact_phone', 'Contact phone', 'tel')}
              {renderField('contact_email', 'Contact email', 'email')}
              {renderField('website', 'Website', 'url', { wide: true })}
            </div>
          </Card>
          <Card title="Location" subtitle="Hospital address and map coordinates." className="hospital-profile__section">
            <div className="hospital-profile__fields">
              {renderField('address', 'Street address', 'text', { wide: true })}
              {renderField('city', 'City', 'text')}
              {renderField('state', 'State', 'text')}
              {renderField('postal_code', 'Postal code', 'text')}
              <div className="hospital-profile__field hospital-profile__field--wide">
                <p className="hospital-profile__subheading"><MapPin size={16} aria-hidden="true" /> Coordinates <span>(optional)</span></p>
              </div>
              {renderField('latitude', 'Latitude', 'number')}
              {renderField('longitude', 'Longitude', 'number')}
            </div>
          </Card>
          <Card title="Hospital details" subtitle="Operational information supported by the API." className="hospital-profile__section">
            <div className="hospital-profile__fields">
              {renderField('total_beds', 'Total beds', 'number')}
              <label className="hospital-profile__toggle hospital-profile__field--wide">
                <span className="hospital-profile__toggle-copy"><strong>Emergency services</strong><span>Emergency care is available at this hospital.</span></span>
                <input type="checkbox" name="emergency_available" checked={draft.emergency_available} onChange={updateField} role="switch" />
                <span className="hospital-profile__toggle-track" aria-hidden="true" />
              </label>
              <label className="hospital-profile__toggle hospital-profile__field--wide">
                <span className="hospital-profile__toggle-copy"><strong>Open 24/7</strong><span>The hospital operates around the clock.</span></span>
                <input type="checkbox" name="available_24_hours" checked={draft.available_24_hours} onChange={updateField} role="switch" />
                <span className="hospital-profile__toggle-track" aria-hidden="true" />
              </label>
              {!draft.available_24_hours && (
                <>
                  {renderField('opening_time', 'Opening time', 'time')}
                  {renderField('closing_time', 'Closing time', 'time')}
                </>
              )}
            </div>
          </Card>
        </div>
        <div className="hospital-profile__actions">
          <Button type="button" variant="secondary" onClick={discardChanges} disabled={saving}>Discard changes</Button>
          <Button type="submit" isLoading={saving} disabled={!isDirty || saving}><Save size={16} aria-hidden="true" /> Save profile</Button>
        </div>
      </form>
    </div>
  );
}
