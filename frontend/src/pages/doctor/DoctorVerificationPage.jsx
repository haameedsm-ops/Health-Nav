import { useCallback, useEffect, useRef, useState } from 'react';
import { FileCheck2, FileUp, ShieldCheck } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavPageLoader } from '../../components/common/HealthNavLoading';
import { ManagementNotice } from '../../components/hospital-admin/ManagementPrimitives';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/apiErrors';
import {
  getMyDoctorStatus,
  submitProfessionalVerification,
  uploadProfessionalVerificationDocument,
} from '../../services/doctorPortalService';
import './doctor-portal-pages.css';

const categories = [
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

const statusDetails = {
  not_submitted: { label: 'Not submitted', variant: 'neutral' },
  pending: { label: 'Pending review', variant: 'warning' },
  needs_information: { label: 'Additional information required', variant: 'warning' },
  resubmitted: { label: 'Resubmitted', variant: 'info' },
  approved: { label: 'Verified', variant: 'success' },
  rejected: { label: 'Rejected', variant: 'error' },
};

function toForm(status) {
  return {
    professional_category: status.professional_category || '',
    display_name: status.display_name || '',
    qualifications: status.qualifications || '',
    specialization: status.specialization || '',
    registration_number: status.registration_number || '',
    issuing_council: status.issuing_council || '',
    registration_date: status.registration_date || '',
  };
}

function formatDate(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function DoctorVerificationPage() {
  const [status, setStatus] = useState(null);
  const [form, setForm] = useState(null);
  const [documentType, setDocumentType] = useState('registration');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);
  const fileInput = useRef(null);

  const loadStatus = useCallback(async (signal) => {
    try {
      const result = await getMyDoctorStatus({ signal });
      if (!signal.aborted) {
        setStatus(result);
        setForm(toForm(result));
        setError('');
      }
    } catch (requestError) {
      if (!signal.aborted) setError(getApiErrorMessage(requestError, 'Unable to load your verification application.'));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadStatus(controller.signal);
    return () => controller.abort();
  }, [loadStatus, retry]);

  const canEdit = ['not_submitted', 'needs_information', 'rejected', 'approved'].includes(status?.verification_status);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: '' }));
    setError('');
    setNotice('');
  }

  function retryStatus() {
    setLoading(true);
    setRetry((value) => value + 1);
  }

  async function uploadDocument(event) {
    event.preventDefault();
    if (!file) {
      setError('Choose a verification document to upload.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFieldErrors((current) => ({ ...current, file: 'The document must be no larger than 10 MB.' }));
      return;
    }
    setUploading(true);
    setError('');
    setNotice('');
    const payload = new FormData();
    payload.append('document_type', documentType);
    payload.append('file', file);
    try {
      const document = await uploadProfessionalVerificationDocument(payload);
      setStatus((current) => ({
        ...current,
        verification_documents: [...(current.verification_documents || []), document],
      }));
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
      setNotice('Your document was uploaded securely for Platform Admin review.');
    } catch (requestError) {
      const errors = getApiFieldErrors(requestError);
      if (Object.keys(errors).length) setFieldErrors(errors);
      else setError(getApiErrorMessage(requestError, 'Unable to upload this document.'));
    } finally {
      setUploading(false);
    }
  }

  async function submitApplication(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    setFieldErrors({});
    try {
      const result = await submitProfessionalVerification({
        ...form,
        registration_date: form.registration_date || null,
      });
      setStatus(result);
      setForm(toForm(result));
      setNotice('Your professional verification application has been submitted.');
    } catch (requestError) {
      const errors = getApiFieldErrors(requestError);
      if (Object.keys(errors).length) setFieldErrors(errors);
      else setError(getApiErrorMessage(requestError, 'Unable to submit your verification application.'));
    } finally {
      setSaving(false);
    }
  }

  const details = statusDetails[status?.verification_status] || statusDetails.not_submitted;
  const history = status?.verification_events || [];

  return (
    <div className="doctor-portal-page">
      <PageHeader
        title="Professional Verification"
        description="Submit your professional credentials for review by an authorized HealthNav Platform Admin."
      />
      {loading ? <HealthNavPageLoader label="Loading your verification application" rows={2} /> : error && !status ? (
        <div className="doctor-portal-page__error">
          <ManagementNotice variant="error">{error}</ManagementNotice>
          <Button variant="secondary" onClick={retryStatus}>Try again</Button>
        </div>
      ) : status && form && (
        <>
          <Card className="doctor-verification__status">
            <div className="doctor-verification__status-heading">
              <span className="doctor-verification__icon"><ShieldCheck size={19} aria-hidden="true" /></span>
              <div>
                <h2>Application status</h2>
                <p>Credential verification is separate from hospital affiliation approval.</p>
              </div>
              <Badge variant={details.variant}>{details.label}</Badge>
            </div>
            {status.requested_information && (
              <ManagementNotice variant="warning">
                Platform Admin requested: {status.requested_information}
              </ManagementNotice>
            )}
            {status.rejection_reason && status.verification_status === 'rejected' && (
              <ManagementNotice variant="error">Review decision: {status.rejection_reason}</ManagementNotice>
            )}
            {status.verification_status === 'pending' && (
              <ManagementNotice>Your application is awaiting review. HealthNav has not performed an automatic registry check.</ManagementNotice>
            )}
            {status.verification_status === 'resubmitted' && (
              <ManagementNotice>
                Your updated application is awaiting another review.
                {status.public_profile_visible && ' Your public profile remains visible, but the verified badge is suspended until review is complete.'}
              </ManagementNotice>
            )}
            {status.verification_status === 'approved' && (
              <ManagementNotice variant="success">Your credentials have been approved by a Platform Admin.</ManagementNotice>
            )}
            {status.verification_status === 'approved' && (
              <ManagementNotice>Submitting updated credential details will temporarily remove the verified status until a Platform Admin reviews the changes.</ManagementNotice>
            )}
            {status.verification_status === 'rejected' && (
              <ManagementNotice variant="error">This application was rejected. Correct the details or documents below and resubmit for review.</ManagementNotice>
            )}
          </Card>

          {error && <ManagementNotice variant="error">{error}</ManagementNotice>}
          {notice && <ManagementNotice variant="success">{notice}</ManagementNotice>}

          <Card className="doctor-portal-page__form-card">
            <div className="doctor-verification__section-heading">
              <div><h2>Professional credentials</h2><p>Provide details relevant to your selected professional category.</p></div>
            </div>
            <form className="doctor-portal-page__form" onSubmit={submitApplication}>
              <label className="doctor-portal-page__field">
                <span className="ui-field__label">Professional category <span aria-hidden="true">*</span></span>
                <select
                  className="management-select"
                  value={form.professional_category}
                  onChange={(event) => update('professional_category', event.target.value)}
                  disabled={!canEdit || saving}
                  required
                >
                  <option value="">Select a category</option>
                  {categories.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </select>
                {fieldErrors.professional_category && <span className="ui-field__error" role="alert">{fieldErrors.professional_category}</span>}
              </label>
              <Input label="Professional name" value={form.display_name} onChange={(event) => update('display_name', event.target.value)} error={fieldErrors.display_name} disabled={!canEdit || saving} required maxLength={200} />
              <Input label="Qualification" value={form.qualifications} onChange={(event) => update('qualifications', event.target.value)} error={fieldErrors.qualifications} disabled={!canEdit || saving} required maxLength={500} placeholder="For example, BDS, BSc Nursing, B.Pharm" />
              <Input label="Specialization (if applicable)" value={form.specialization} onChange={(event) => update('specialization', event.target.value)} error={fieldErrors.specialization} disabled={!canEdit || saving} maxLength={150} />
              <Input label="Professional registration number" value={form.registration_number} onChange={(event) => update('registration_number', event.target.value)} error={fieldErrors.registration_number} disabled={!canEdit || saving} required maxLength={100} />
              <Input label="Issuing council or authority" value={form.issuing_council} onChange={(event) => update('issuing_council', event.target.value)} error={fieldErrors.issuing_council} disabled={!canEdit || saving} required maxLength={255} placeholder="The professional regulator that issued your registration" />
              <Input label="Registration date (if available)" type="date" value={form.registration_date} onChange={(event) => update('registration_date', event.target.value)} error={fieldErrors.registration_date} disabled={!canEdit || saving} />
              {canEdit && (
                <div className="doctor-portal-page__form-footer">
                  <Button type="submit" isLoading={saving}>
                    <FileCheck2 size={16} aria-hidden="true" />
                    {status.verification_status === 'needs_information' || status.verification_status === 'rejected'
                      ? 'Resubmit for review'
                      : status.verification_status === 'approved'
                        ? 'Submit updated credentials for review'
                        : 'Submit for verification'}
                  </Button>
                </div>
              )}
            </form>
          </Card>

          <Card className="doctor-portal-page__form-card">
            <div className="doctor-verification__section-heading">
              <div><h2>Supporting documents</h2><p>Only upload evidence requested for your professional review. Never upload passwords, OTPs, Aadhaar, or bank details.</p></div>
            </div>
            {canEdit && (
              <>
                <ManagementNotice>
                  Documents are stored privately and can only be accessed by authorized Platform Admin reviewers. They are not visible to hospitals or the public.
                </ManagementNotice>
              <form className="doctor-verification__upload" onSubmit={uploadDocument}>
                <label className="doctor-portal-page__field">
                  <span className="ui-field__label">Document purpose</span>
                  <select className="management-select" value={documentType} onChange={(event) => setDocumentType(event.target.value)} disabled={uploading}>
                    <option value="registration">Professional registration evidence</option>
                    <option value="qualification">Qualification evidence</option>
                    <option value="other">Other requested evidence</option>
                  </select>
                </label>
                <label className="doctor-portal-page__field doctor-verification__file">
                  <span className="ui-field__label">Document (PDF, PNG or JPEG; max 10 MB)</span>
                  <input ref={fileInput} type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={(event) => { setFile(event.target.files?.[0] || null); setFieldErrors((current) => ({ ...current, file: '' })); }} disabled={uploading} />
                  {fieldErrors.file && <span className="ui-field__error" role="alert">{fieldErrors.file}</span>}
                </label>
                <div className="doctor-verification__upload-action">
                  <Button type="submit" variant="secondary" isLoading={uploading}><FileUp size={16} aria-hidden="true" />Upload document</Button>
                </div>
              </form>
              </>
            )}
            {!!status.verification_documents?.length && (
              <ul className="doctor-verification__documents">
                {status.verification_documents.map((document) => (
                  <li key={document.id}>
                    <FileCheck2 size={16} aria-hidden="true" />
                    <span>{document.original_filename}</span>
                    <Badge variant="neutral">{document.document_type.replaceAll('_', ' ')}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {!!history.length && (
            <Card className="doctor-verification__history">
              <h2>Review history</h2>
              <ol>
                {history.map((event, index) => (
                  <li key={`${event.created_at}-${event.new_status}-${index}`}>
                    <Badge variant={statusDetails[event.new_status]?.variant || 'neutral'}>
                      {statusDetails[event.new_status]?.label || event.new_status}
                    </Badge>
                    <span>{event.reason || 'Status updated.'}</span>
                    <time dateTime={event.created_at}>{formatDate(event.created_at)}</time>
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
