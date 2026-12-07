import { useEffect, useState } from 'react';
import { Check, Download, Eye, Mail, ShieldCheck, Stethoscope, X } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavInlineLoader } from '../../components/common/HealthNavLoading';
import {
  ManagementDialog,
  ManagementNotice,
} from '../../components/hospital-admin/ManagementPrimitives';
import { getApiErrorMessage } from '../../services/apiErrors';
import {
  downloadPlatformDoctorVerificationDocument,
  getPlatformDoctorVerification,
  listPlatformDoctorVerifications,
  resendPlatformDoctorActivation,
  reviewPlatformDoctorVerification,
} from '../../services/platformDoctorService';
import './platform-doctor-verification.css';

const reviewStatuses = [
  ['pending', 'Pending review'],
  ['resubmitted', 'Resubmitted'],
  ['needs_information', 'Information requested'],
  ['approved', 'Verified'],
  ['rejected', 'Rejected'],
];

const statusDetails = Object.fromEntries([
  ['not_submitted', { label: 'Not submitted', variant: 'neutral' }],
  ['pending', { label: 'Pending review', variant: 'warning' }],
  ['needs_information', { label: 'Information requested', variant: 'warning' }],
  ['resubmitted', { label: 'Resubmitted', variant: 'info' }],
  ['approved', { label: 'Verified', variant: 'success' }],
  ['rejected', { label: 'Rejected', variant: 'error' }],
]);

const categoryLabels = {
  modern_medicine: 'Modern medicine',
  dentistry: 'Dentistry',
  ayurveda: 'Ayurveda',
  yoga_naturopathy: 'Yoga and naturopathy',
  unani: 'Unani',
  siddha: 'Siddha',
  homeopathy: 'Homeopathy',
  nursing: 'Nursing',
  pharmacy: 'Pharmacy',
  physiotherapy: 'Physiotherapy',
  other_healthcare: 'Other healthcare profession',
};

function formatDate(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function VerificationDetails({ doctor, onDownload, downloading }) {
  const fields = [
    ['Professional name', doctor.display_name],
    ['Account email', doctor.email],
    ['Category', categoryLabels[doctor.professional_category] || doctor.professional_category],
    ['Qualification', doctor.qualifications],
    ['Specialization', doctor.specialization || 'Not applicable / not provided'],
    ['Registration number', doctor.registration_number],
    ['Issuing council or authority', doctor.issuing_council],
    ['Registration date', doctor.registration_date],
    ['Years of experience', doctor.experience_years],
    ['Application submitted', formatDate(doctor.updated_at)],
  ];
  const status = statusDetails[doctor.verification_status] || statusDetails.not_submitted;
  const canReview = ['pending', 'resubmitted'].includes(doctor.verification_status);

  return (
    <div className="platform-doctor-verification__details">
      <div className="platform-doctor-verification__identity">
        <span><Stethoscope size={19} aria-hidden="true" /></span>
        <div><h3>{doctor.display_name}</h3><Badge variant={status.variant}>{status.label}</Badge></div>
      </div>
      <dl>
        {fields.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value || 'Not provided'}</dd></div>
        ))}
        {doctor.rejection_reason && (
          <div className="platform-doctor-verification__wide">
            <dt>Decision reason</dt><dd>{doctor.rejection_reason}</dd>
          </div>
        )}
        <div className="platform-doctor-verification__wide">
          <dt>Supporting documents</dt>
          <dd>
            {doctor.verification_documents?.length ? (
              <ul className="platform-doctor-verification__documents">
                {doctor.verification_documents.map((document) => (
                  <li key={document.id}>
                    <div><strong>{document.original_filename}</strong><span>{document.document_type.replaceAll('_', ' ')} · uploaded {formatDate(document.created_at)}</span></div>
                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={downloading === document.id}
                      disabled={downloading !== null && downloading !== document.id}
                      onClick={() => onDownload(document)}
                    >
                      <Download size={14} aria-hidden="true" />Download
                    </Button>
                  </li>
                ))}
              </ul>
            ) : 'No supporting documents submitted.'}
          </dd>
        </div>
        <div className="platform-doctor-verification__wide">
          <dt>Review history</dt>
          <dd>
            {doctor.verification_events?.length ? (
              <ol className="platform-doctor-verification__history">
                {doctor.verification_events.map((event, index) => {
                  const eventStatus = statusDetails[event.new_status] || statusDetails.not_submitted;
                  return (
                    <li key={`${event.created_at}-${event.new_status}-${index}`}>
                      <Badge variant={eventStatus.variant}>{eventStatus.label}</Badge>
                      <span>{event.reason || 'Status updated.'}</span>
                      <time dateTime={event.created_at}>{formatDate(event.created_at)}</time>
                    </li>
                  );
                })}
              </ol>
            ) : 'No review history is available.'}
          </dd>
        </div>
      </dl>
      {canReview && <ManagementNotice>Use official sources where available. Do not mark registry checks complete unless an actual reliable verification was performed.</ManagementNotice>}
    </div>
  );
}

function DecisionForm({ doctor, action, onCancel, onConfirm, saving, error }) {
  const [reason, setReason] = useState('');
  const reasonRequired = action !== 'approve';
  const actionText = {
    approve: 'Approve credentials',
    reject: 'Reject application',
    request_information: 'Request information',
  }[action];

  function submit(event) {
    event.preventDefault();
    onConfirm(reason.trim());
  }

  return (
    <form className="platform-doctor-verification__decision" onSubmit={submit}>
      <p>Record this decision for <strong>{doctor.display_name}</strong>. Approval confirms the information reviewed by HealthNav; it does not imply an automatic registry integration.</p>
      {reasonRequired && (
        <label className="doctor-portal-page__field">
          <span className="ui-field__label">{action === 'request_information' ? 'Information needed' : 'Reason'} <span aria-hidden="true">*</span></span>
          <textarea
            className="management-form__textarea"
            rows="4"
            maxLength={2000}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
          />
        </label>
      )}
      {error && <ManagementNotice variant="error">{error}</ManagementNotice>}
      <div className="management-form__footer">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="submit" isLoading={saving} disabled={saving || (reasonRequired && !reason.trim())}>{actionText}</Button>
      </div>
    </form>
  );
}

export default function PlatformDoctorVerificationsPage() {
  const [status, setStatus] = useState('pending');
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [response, setResponse] = useState({ key: '', count: 0, next: null, previous: null, results: [], error: '' });
  const [selection, setSelection] = useState(null);
  const [detail, setDetail] = useState({ doctor: null, loading: false, error: '' });
  const [decision, setDecision] = useState(null);
  const [decisionError, setDecisionError] = useState('');
  const [saving, setSaving] = useState(false);
  const [resending, setResending] = useState(false);
  const [downloading, setDownloading] = useState(null);
  const [message, setMessage] = useState('');

  const requestKey = `${status}:${page}:${retry}`;
  useEffect(() => {
    const controller = new AbortController();
    listPlatformDoctorVerifications(
      { ...(status ? { status } : {}), page },
      { signal: controller.signal },
    ).then((result) => {
      if (!controller.signal.aborted) setResponse({ key: requestKey, ...result, error: '' });
    }).catch((error) => {
      if (!controller.signal.aborted) {
        setResponse({ key: requestKey, count: 0, next: null, previous: null, results: [], error: getApiErrorMessage(error, 'Unable to load professional applications.') });
      }
    });
    return () => controller.abort();
  }, [page, requestKey, retry, status]);

  useEffect(() => {
    if (!selection) return undefined;
    const controller = new AbortController();
    getPlatformDoctorVerification(selection.id, { signal: controller.signal })
      .then((doctor) => {
        if (!controller.signal.aborted) setDetail({ doctor, loading: false, error: '' });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setDetail({ doctor: null, loading: false, error: getApiErrorMessage(error, 'Unable to load application details.') });
      });
    return () => controller.abort();
  }, [selection]);

  const isLoading = response.key !== requestKey;
  const applications = isLoading ? [] : response.results;

  async function downloadDocument(document) {
    setDownloading(document.id);
    setDecisionError('');
    try {
      const blob = await downloadPlatformDoctorVerificationDocument(detail.doctor.id, document.id);
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      const extension = document.original_filename.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'document';
      link.href = url;
      link.download = `professional-verification-${document.id}.${extension}`;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setDecisionError(getApiErrorMessage(error, 'Unable to download the verification document.'));
    } finally {
      setDownloading(null);
    }
  }

  async function confirmDecision(reason) {
    if (!detail.doctor || !decision) return;
    setSaving(true);
    setDecisionError('');
    try {
      const updated = await reviewPlatformDoctorVerification(detail.doctor.id, decision, reason);
      setDetail({ doctor: updated, loading: false, error: '' });
      setDecision(null);
      setMessage(updated.activation_email_sent === false
        ? `${updated.display_name} was approved, but the activation email could not be delivered. Resend it after the cooldown.`
        : `${updated.display_name} verification status updated.`);
      setRetry((value) => value + 1);
    } catch (error) {
      setDecisionError(getApiErrorMessage(error, 'Unable to update the verification decision.'));
    } finally {
      setSaving(false);
    }
  }

  async function resendActivation() {
    if (!detail.doctor) return;
    setResending(true);
    setDecisionError('');
    try {
      const result = await resendPlatformDoctorActivation(detail.doctor.id);
      setMessage(result.message);
    } catch (error) {
      setDecisionError(getApiErrorMessage(error, 'Unable to resend the activation email.'));
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="platform-doctor-verification">
      <PageHeader title="Professional Verifications" description="Review healthcare professional credentials independently of hospital affiliation requests." />
      {message && <ManagementNotice variant="success">{message}</ManagementNotice>}
      {response.error && !isLoading && (
        <div className="platform-doctor-verification__error">
          <ManagementNotice variant="error">{response.error}</ManagementNotice>
          <Button variant="secondary" onClick={() => setRetry((value) => value + 1)}>Try again</Button>
        </div>
      )}
      <Card className="platform-doctor-verification__queue">
        <div className="platform-doctor-verification__queue-heading">
          <div><h2>Applications</h2><p>{isLoading ? 'Loading…' : `${response.count} ${response.count === 1 ? 'application' : 'applications'}`}</p></div>
          <label className="doctor-portal-page__field">
            <span className="ui-field__label">Application status</span>
            <select className="management-select" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="">All submitted applications</option>
              {reviewStatuses.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>
        </div>
        {isLoading ? <HealthNavInlineLoader label="Loading professional applications…" /> : response.error ? null : applications.length ? (
          <div className="platform-doctor-verification__table-wrap">
            <table className="platform-doctor-verification__table">
              <thead><tr><th>Professional</th><th>Category</th><th>Registration</th><th>Status</th><th>Submitted</th><th>Action</th></tr></thead>
              <tbody>
                {applications.map((doctor) => {
                  const state = statusDetails[doctor.verification_status] || statusDetails.not_submitted;
                  return (
                    <tr key={doctor.id}>
                      <td><strong>{doctor.display_name}</strong><span>{doctor.email}</span></td>
                      <td>{categoryLabels[doctor.professional_category] || doctor.professional_category || 'Not provided'}</td>
                      <td>{doctor.registration_number || 'Not provided'}</td>
                      <td><Badge variant={state.variant}>{state.label}</Badge></td>
                      <td>{formatDate(doctor.updated_at)}</td>
                      <td><Button variant="ghost" size="sm" onClick={() => { setSelection(doctor); setDetail({ doctor: null, loading: true, error: '' }); setDecisionError(''); }}><Eye size={14} aria-hidden="true" />Review</Button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={ShieldCheck} title="No applications found" description="Submitted professional verification applications matching this status will appear here." />
        )}
        {!isLoading && !response.error && response.count > 0 && (
          <nav className="platform-doctor-verification__pagination" aria-label="Professional application pages">
            <Button variant="secondary" disabled={!response.previous} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</Button>
            <span>Page {page}</span>
            <Button variant="secondary" disabled={!response.next} onClick={() => setPage((value) => value + 1)}>Next</Button>
          </nav>
        )}
      </Card>

      {selection && (
        <ManagementDialog
          title={decision === 'approve' ? 'Approve professional credentials?' : decision === 'reject' ? 'Reject verification application?' : decision === 'request_information' ? 'Request additional information?' : 'Professional verification review'}
          description={decision ? 'This review decision will be recorded in the verification history.' : 'Credential information and private supporting documents are restricted to Platform Admin reviewers.'}
          onClose={() => { if (!saving && downloading === null) { setSelection(null); setDecision(null); setDetail({ doctor: null, loading: false, error: '' }); } }}
        >
          {detail.loading ? <HealthNavInlineLoader label="Loading application details…" /> : detail.error ? (
            <div className="platform-doctor-verification__error">
              <ManagementNotice variant="error">{detail.error}</ManagementNotice>
              <Button variant="secondary" onClick={() => { setDetail({ doctor: null, loading: true, error: '' }); setSelection((current) => ({ ...current })); }}>Retry</Button>
            </div>
          ) : detail.doctor && decision ? (
            <DecisionForm
              doctor={detail.doctor}
              action={decision}
              onCancel={() => { setDecision(null); setDecisionError(''); }}
              onConfirm={confirmDecision}
              saving={saving}
              error={decisionError}
            />
          ) : detail.doctor && (
            <>
              {decisionError && <ManagementNotice variant="error">{decisionError}</ManagementNotice>}
              <VerificationDetails doctor={detail.doctor} onDownload={downloadDocument} downloading={downloading} />
              {['pending', 'resubmitted'].includes(detail.doctor.verification_status) && (
                <div className="platform-doctor-verification__actions">
                  <Button variant="secondary" onClick={() => { setDecisionError(''); setDecision('request_information'); }}>Request information</Button>
                  <Button variant="secondary" className="platform-doctor-verification__reject" onClick={() => { setDecisionError(''); setDecision('reject'); }}><X size={15} aria-hidden="true" />Reject</Button>
                  <Button onClick={() => { setDecisionError(''); setDecision('approve'); }}><Check size={15} aria-hidden="true" />Approve</Button>
                </div>
              )}
              {detail.doctor.verification_status === 'approved' && detail.doctor.activation_required && (
                <div className="platform-doctor-verification__actions">
                  <Button variant="secondary" isLoading={resending} disabled={resending} onClick={resendActivation}>
                    <Mail size={15} aria-hidden="true" />Resend activation email
                  </Button>
                </div>
              )}
            </>
          )}
        </ManagementDialog>
      )}
    </div>
  );
}
