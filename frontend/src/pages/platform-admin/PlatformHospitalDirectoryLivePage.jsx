import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  Check,
  ClipboardCheck,
  Clock3,
  Eye,
  FileDown,
  MapPin,
  Mail,
  Search,
  ShieldCheck,
  ShieldOff,
  X,
} from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavInlineLoader } from '../../components/common/HealthNavLoading';
import {
  ManagementDialog,
  ManagementNotice,
  ManagementStat,
} from '../../components/hospital-admin/ManagementPrimitives';
import { getApiErrorMessage } from '../../services/apiErrors';
import {
  changePlatformHospitalStatus,
  downloadPlatformHospitalDocument,
  getPlatformHospital,
  listPlatformHospitals,
  resendPlatformHospitalActivation,
} from '../../services/platformHospitalService';
import './platform-hospitals.css';

const statuses = [
  'pending',
  'under_review',
  'needs_information',
  'resubmitted',
  'approved',
  'rejected',
  'suspended',
];
const statusNames = {
  pending: 'Pending',
  under_review: 'Under review',
  needs_information: 'Additional information required',
  resubmitted: 'Resubmitted',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
};

function statusVariant(status) {
  return ({
    pending: 'warning',
    under_review: 'info',
    needs_information: 'warning',
    resubmitted: 'info',
    approved: 'success',
    rejected: 'error',
    suspended: 'neutral',
  })[status] || 'neutral';
}

function formatDate(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function HospitalDetails({
  hospital,
  onDownloadDocument,
  downloadingDocumentId,
  documentError,
}) {
  const address = [hospital.address, hospital.city, hospital.state, hospital.postal_code]
    .filter(Boolean)
    .join(', ');
  const fields = [
    ['Hospital type', hospital.hospital_type],
    ['Description', hospital.description],
    ['Address', address],
    ['Contact email', hospital.contact_email],
    ['Contact phone', hospital.contact_phone],
    ['Website', hospital.website],
    ['Applicant email', hospital.applicant_email],
    ['Registration number', hospital.registration_number],
    ['Registration type', hospital.registration_type],
    ['Established', hospital.established_year],
    ['Total beds', hospital.total_beds],
    ['Emergency available', hospital.emergency_available ? 'Yes' : 'No'],
    ['Available 24 hours', hospital.available_24_hours ? 'Yes' : 'No'],
    ['Submitted', formatDate(hospital.created_at)],
    ['Reviewed', formatDate(hospital.reviewed_at)],
    ['Review note', hospital.rejection_reason || hospital.suspension_reason],
  ];

  return (
    <div className="platform-hospital-details">
      <div className="platform-hospital-details__heading">
        <span className="platform-hospital__mark" aria-hidden="true"><Building2 size={19} /></span>
        <div>
          <h3>{hospital.name}</h3>
          <Badge variant={statusVariant(hospital.status)}>{statusNames[hospital.status]}</Badge>
        </div>
      </div>
      <dl>
        {fields.filter(([, value]) => value !== null && value !== undefined && value !== '').map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {label === 'Contact email' || label === 'Applicant email'
                ? <a href={`mailto:${value}`}>{value}</a>
                : label === 'Contact phone'
                  ? <a href={`tel:${String(value).replace(/\s/g, '')}`}>{value}</a>
                  : label === 'Website'
                    ? <a href={value} target="_blank" rel="noreferrer">{value}</a>
                    : value}
            </dd>
          </div>
        ))}
        <div className="platform-hospital-details__wide">
          <dt>Supporting documents</dt>
          <dd>
            {hospital.documents?.length ? (
              <ul className="platform-hospital-documents">
                {hospital.documents.map((document) => (
                  <li key={document.id}>
                    <span>{document.original_filename} · {formatDate(document.created_at)}</span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onDownloadDocument(document)}
                      disabled={downloadingDocumentId === document.id}
                    >
                      <FileDown size={14} aria-hidden="true" />
                      {downloadingDocumentId === document.id ? 'Downloading…' : 'Download securely'}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : 'No supporting documents were submitted.'}
            {documentError && <ManagementNotice variant="error">{documentError}</ManagementNotice>}
          </dd>
        </div>
        <div className="platform-hospital-details__wide">
          <dt>Status history</dt>
          <dd>
            {hospital.status_events?.length ? (
              <ol className="platform-hospital-history">
                {hospital.status_events.map((event, index) => (
                  <li key={`${event.created_at}-${event.new_status}-${index}`}>
                    <Badge variant={statusVariant(event.new_status)}>{statusNames[event.new_status] || event.new_status}</Badge>
                    <span>{event.reason || 'Status updated.'}</span>
                    <time dateTime={event.created_at}>{formatDate(event.created_at)}</time>
                  </li>
                ))}
              </ol>
            ) : 'No status history is available.'}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function StatusChangeDialog({ hospital, action, onCancel, onConfirm, saving, error }) {
  const [reason, setReason] = useState('');
  const requiresReason = ['reject', 'suspend', 'request_information'].includes(action);
  const actionLabels = {
    begin_review: 'Begin review',
    request_information: 'Request additional information',
    approve: 'Approve application',
    reject: 'Reject application',
    suspend: 'Suspend hospital',
    reinstate: 'Reinstate hospital',
  };

  function submit(event) {
    event.preventDefault();
    onConfirm(reason.trim());
  }

  return (
    <form className="platform-hospital-form" onSubmit={submit}>
      <p className="platform-hospital-form__summary">
        Confirm this status change for <strong>{hospital.name}</strong>. This change will be recorded by the platform.
      </p>
      {error && <ManagementNotice variant="error">{error}</ManagementNotice>}
      {requiresReason && (
        <div className="platform-hospital-form__field">
          <label className="ui-field__label" htmlFor="hospital-status-reason">
            {action === 'request_information' ? 'Information requested' : 'Reason'} <span aria-hidden="true">*</span>
          </label>
          <textarea
            id="hospital-status-reason"
            className="management-form__textarea"
            rows="4"
            maxLength={2000}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
          />
        </div>
      )}
      <div className="management-form__footer">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="submit" isLoading={saving} disabled={saving || (requiresReason && !reason.trim())}>
          {actionLabels[action]}
        </Button>
      </div>
    </form>
  );
}

function HospitalActions({ hospital, onView, onStatus }) {
  const canReview = ['pending', 'resubmitted'].includes(hospital.status);
  const canDecide = ['pending', 'under_review', 'resubmitted'].includes(hospital.status);
  return (
    <div className="platform-hospital__actions" aria-label={`Actions for ${hospital.name}`}>
      <Button variant="ghost" size="sm" onClick={onView} aria-label={`View ${hospital.name}`}>
        <Eye size={14} aria-hidden="true" />View
      </Button>
      {canReview && (
        <Button variant="ghost" size="sm" onClick={() => onStatus('begin_review')} aria-label={`Begin review of ${hospital.name}`}>
          <ClipboardCheck size={14} aria-hidden="true" />Review
        </Button>
      )}
      {canDecide && <>
        <Button variant="ghost" size="sm" onClick={() => onStatus('request_information')} aria-label={`Request information from ${hospital.name}`}>
          <FileDown size={14} aria-hidden="true" />Request info
        </Button>
        <Button variant="ghost" size="sm" onClick={() => onStatus('approve')} aria-label={`Approve ${hospital.name}`}>
          <Check size={14} aria-hidden="true" />Approve
        </Button>
        <Button variant="ghost" size="sm" className="platform-hospital__action-danger" onClick={() => onStatus('reject')} aria-label={`Reject ${hospital.name}`}>
          <X size={14} aria-hidden="true" />Reject
        </Button>
      </>}
      {hospital.status === 'approved' && (
        <Button variant="ghost" size="sm" className="platform-hospital__action-danger" onClick={() => onStatus('suspend')} aria-label={`Suspend ${hospital.name}`}>
          <ShieldOff size={14} aria-hidden="true" />Suspend
        </Button>
      )}
      {hospital.status === 'suspended' && (
        <Button variant="ghost" size="sm" onClick={() => onStatus('reinstate')} aria-label={`Reinstate ${hospital.name}`}>
          <ShieldCheck size={14} aria-hidden="true" />Reinstate
        </Button>
      )}
    </div>
  );
}

function DirectoryTable({ hospitals, onView, onStatus }) {
  return (
    <div className="platform-hospital__table-wrap">
      <table className="platform-hospital__table">
        <thead><tr>
          <th scope="col">Hospital</th>
          <th scope="col">Registration number</th>
          <th scope="col">Type</th>
          <th scope="col">Location</th>
          <th scope="col">Contact / Applicant</th>
          <th scope="col">Registered</th>
          <th scope="col">Status</th>
          <th scope="col">Actions</th>
        </tr></thead>
        <tbody>
          {hospitals.map((hospital) => (
            <tr key={hospital.id}>
              <td><div className="platform-hospital__identity"><span className="platform-hospital__mark"><Building2 size={19} /></span><strong>{hospital.name}</strong></div></td>
              <td>{hospital.registration_number || 'Not provided'}</td>
              <td>{hospital.hospital_type || 'Not provided'}</td>
              <td>{hospital.city}, {hospital.state}</td>
              <td>
                {hospital.contact_email && <a href={`mailto:${hospital.contact_email}`}>{hospital.contact_email}</a>}
                {hospital.applicant_email && <span>Applicant: {hospital.applicant_email}</span>}
              </td>
              <td>{formatDate(hospital.created_at)}</td>
              <td><Badge variant={statusVariant(hospital.status)}>{statusNames[hospital.status]}</Badge></td>
              <td><HospitalActions hospital={hospital} onView={() => onView(hospital)} onStatus={(action) => onStatus(hospital, action)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="platform-hospital__mobile-list">
        {hospitals.map((hospital) => (
          <article className="platform-hospital__mobile-card" key={hospital.id}>
            <div className="platform-hospital__mobile-heading">
              <div className="platform-hospital__identity">
                <span className="platform-hospital__mark"><Building2 size={19} /></span>
                <div><strong>{hospital.name}</strong><span>{hospital.registration_number || 'Registration number not provided'}</span></div>
              </div>
              <Badge variant={statusVariant(hospital.status)}>{statusNames[hospital.status]}</Badge>
            </div>
            <p className="platform-hospital__location"><MapPin size={14} aria-hidden="true" />{hospital.city}, {hospital.state} · {hospital.hospital_type}</p>
            <dl>
              <div><dt>Contact</dt><dd>{hospital.contact_email || 'Not provided'}</dd></div>
              <div><dt>Applicant</dt><dd>{hospital.applicant_email || 'Not provided'}</dd></div>
              <div><dt>Registered</dt><dd>{formatDate(hospital.created_at)}</dd></div>
            </dl>
            <HospitalActions hospital={hospital} onView={() => onView(hospital)} onStatus={(action) => onStatus(hospital, action)} />
          </article>
        ))}
      </div>
    </div>
  );
}

export default function PlatformHospitalDirectoryLivePage({ approvalsOnly = false }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') || '';
  const status = searchParams.has('status') ? searchParams.get('status') : (approvalsOnly ? 'pending' : '');
  const requestedPage = Number(searchParams.get('page'));
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const [retryCount, setRetryCount] = useState(0);
  const [detailRetryCount, setDetailRetryCount] = useState(0);
  const [detail, setDetail] = useState({ id: null, hospital: null, loading: false, error: '' });
  const [statusCounts, setStatusCounts] = useState(null);
  const [statusCountsError, setStatusCountsError] = useState('');
  const [response, setResponse] = useState({
    key: '',
    count: 0,
    next: null,
    previous: null,
    results: [],
    error: '',
  });
  const [dialog, setDialog] = useState(null);
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);
  const [resendingActivation, setResendingActivation] = useState(false);
  const [message, setMessage] = useState('');
  const [documentState, setDocumentState] = useState({ id: null, downloadingId: null, error: '' });

  const requestKey = JSON.stringify({ search: search.trim(), status, page, retryCount });
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => {
      const params = Object.fromEntries(
        Object.entries({ search: search.trim(), status, page }).filter(([, value]) => value !== ''),
      );
      listPlatformHospitals(params, { signal: controller.signal })
        .then((result) => {
          if (active) setResponse({ key: requestKey, ...result, error: '' });
        })
        .catch((error) => {
          if (!active || controller.signal.aborted) return;
          setResponse({
            key: requestKey,
            count: 0,
            next: null,
            previous: null,
            results: [],
            error: getApiErrorMessage(error, 'Unable to load hospital registrations.'),
          });
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [page, requestKey, retryCount, search, status]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all(statuses.map((value) => listPlatformHospitals(
      { status: value, page_size: 1 },
      { signal: controller.signal },
    )))
      .then((counts) => {
        if (!controller.signal.aborted) {
          setStatusCounts(Object.fromEntries(statuses.map((value, index) => [value, counts[index].count])));
          setStatusCountsError('');
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setStatusCountsError(getApiErrorMessage(error, 'Unable to load hospital status totals.'));
        }
      });
    return () => controller.abort();
  }, [retryCount]);

  useEffect(() => {
    if (dialog?.mode !== 'details') return undefined;
    const controller = new AbortController();
    const hospitalId = dialog.hospital.id;
    getPlatformHospital(hospitalId, { signal: controller.signal })
      .then((hospital) => {
        if (!controller.signal.aborted) setDetail({ id: hospitalId, hospital, loading: false, error: '' });
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setDetail({
            id: hospitalId,
            hospital: null,
            loading: false,
            error: getApiErrorMessage(requestError, 'Unable to load hospital details.'),
          });
        }
      });
    return () => controller.abort();
  }, [dialog?.mode, dialog?.hospital?.id, detailRetryCount]);

  function updateDirectoryParams(update, { replace = true } = {}) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      update(next);
      return next;
    }, { replace });
  }

  const hospitals = response.key === requestKey ? response.results : [];
  const isLoading = response.key !== requestKey;
  const error = isLoading ? '' : response.error;
  const count = isLoading ? 0 : response.count;
  async function confirmStatusChange(reason) {
    if (!dialog?.hospital || !dialog.action) return;
    setSaving(true);
    setActionError('');
    try {
      const updatedHospital = await changePlatformHospitalStatus(dialog.hospital.id, dialog.action, reason);
      setDialog(null);
      setMessage(updatedHospital.activation_email_sent === false
        ? `${dialog.hospital.name} was approved, but the activation email could not be delivered. Resend it after the cooldown.`
        : `${dialog.hospital.name} status updated successfully.`);
      setRetryCount((current) => current + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Could not update hospital status.'));
    } finally {
      setSaving(false);
    }
  }

  async function resendHospitalActivation() {
    const hospital = detail.hospital;
    if (!hospital?.activation_admin_id) return;
    setResendingActivation(true);
    setActionError('');
    try {
      const result = await resendPlatformHospitalActivation(
        hospital.id,
        hospital.activation_admin_id,
      );
      setMessage(result.message);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Could not resend the hospital activation email.'));
    } finally {
      setResendingActivation(false);
    }
  }

  async function downloadDocument(document) {
    if (!detail.hospital) return;
    setDocumentState({ id: detail.hospital.id, downloadingId: document.id, error: '' });
    try {
      const blob = await downloadPlatformHospitalDocument(detail.hospital.id, document.id);
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      const extension = {
        'application/pdf': '.pdf',
        'image/png': '.png',
        'image/jpeg': '.jpg',
      }[document.content_type] || '';
      link.download = `hospital-registration-${detail.hospital.id}-${document.id}${extension}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      setDocumentState({
        id: detail.hospital.id,
        downloadingId: null,
        error: getApiErrorMessage(requestError, 'Unable to securely download this document.'),
      });
    } finally {
      setDocumentState((current) => ({ ...current, downloadingId: null }));
    }
  }

  function clearFilters() {
    updateDirectoryParams((next) => {
      next.delete('search');
      next.delete('page');
      if (approvalsOnly) next.set('status', 'pending');
      else next.delete('status');
    });
  }

  const pageTitle = approvalsOnly ? 'Hospital Approvals' : 'Hospital Directory';
  const description = approvalsOnly
    ? 'Review submitted hospital applications and manage their verification status.'
    : 'Search and manage hospital registrations across HealthNav.';
  const stats = approvalsOnly ? null : (
    <section className="platform-hospital__stats" aria-label="Hospital statistics">
      {[
        ['Matching hospitals', count, Building2, 'teal'],
        ['Pending', statusCounts?.pending || 0, Clock3, 'amber'],
        ['Under review', statusCounts?.under_review || 0, ClipboardCheck, 'blue'],
        ['Needs information', statusCounts?.needs_information || 0, FileDown, 'amber'],
        ['Resubmitted', statusCounts?.resubmitted || 0, Clock3, 'blue'],
        ['Approved', statusCounts?.approved || 0, Check, 'green'],
        ['Rejected', statusCounts?.rejected || 0, X, 'blue'],
        ['Suspended', statusCounts?.suspended || 0, ShieldOff, 'amber'],
      ].map(([label, value, icon, tone]) => (
        <ManagementStat key={label} label={label} value={value} icon={icon} tone={tone} />
      ))}
    </section>
  );

  return (
    <div className="platform-hospital">
      <PageHeader title={pageTitle} description={description} className="platform-hospital__header" />
      {message && <ManagementNotice variant="success">{message}</ManagementNotice>}
      {statusCountsError && (
        <div className="platform-hospital__load-error">
          <ManagementNotice variant="error">{statusCountsError}</ManagementNotice>
          <Button variant="secondary" onClick={() => setRetryCount((current) => current + 1)}>Try again</Button>
        </div>
      )}
      {stats}
      <Card className="platform-hospital__directory">
        <div className="platform-hospital__directory-heading">
          <div>
            <h2>{approvalsOnly ? 'Applications for review' : 'Registered hospitals'}</h2>
            <p>{isLoading ? 'Loading…' : `${count} ${count === 1 ? 'hospital' : 'hospitals'} found`}</p>
          </div>
          {(search || (approvalsOnly ? status !== 'pending' : status)) && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>
          )}
        </div>
        <div className="platform-hospital__filters">
          <Input
            id={approvalsOnly ? 'approval-search' : 'hospital-search'}
            label="Search hospitals"
            placeholder="Name, registration number, email, or location"
            icon={Search}
            value={search}
            onChange={(event) => updateDirectoryParams((next) => {
              const value = event.target.value.trim();
              if (value) next.set('search', value);
              else next.delete('search');
              next.delete('page');
            })}
          />
          <div className="management-filter">
            <label htmlFor="platform-hospital-status" className="ui-field__label">Status</label>
            <select
              id="platform-hospital-status"
              className="management-select"
              value={status}
              onChange={(event) => updateDirectoryParams((next) => {
                if (event.target.value) next.set('status', event.target.value);
                else if (approvalsOnly) next.set('status', '');
                else next.delete('status');
                next.delete('page');
              }, { replace: false })}
            >
              <option value="">All statuses</option>
              {statuses.map((value) => <option value={value} key={value}>{statusNames[value]}</option>)}
            </select>
          </div>
        </div>
        {error ? (
          <div className="platform-hospital__load-error">
            <ManagementNotice variant="error">{error}</ManagementNotice>
            <Button variant="secondary" onClick={() => setRetryCount((current) => current + 1)}>Try again</Button>
          </div>
        ) : isLoading ? (
          <HealthNavInlineLoader label="Loading hospital registrations…" />
        ) : hospitals.length ? (
          <DirectoryTable
            hospitals={hospitals}
            onView={(hospital) => {
              setDetail({ id: hospital.id, hospital: null, loading: true, error: '' });
              setDialog({ mode: 'details', hospital });
            }}
            onStatus={(hospital, action) => { setActionError(''); setDialog({ mode: 'status', hospital, action }); }}
          />
        ) : (
          <EmptyState
            icon={Search}
            title={search || status ? 'No hospitals match these filters' : 'No hospital records yet'}
            description={search || status ? 'Try another search or clear the current filters.' : 'Hospital registrations will appear here when submitted.'}
            action={(search || status) ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button> : undefined}
          />
        )}
        {!isLoading && !error && count > 0 && (
          <nav className="doctor-directory-pagination" aria-label="Hospital pages">
            <Button variant="secondary" disabled={!response.previous} onClick={() => updateDirectoryParams((next) => {
              if (page > 2) next.set('page', String(page - 1));
              else next.delete('page');
            }, { replace: false })}>Previous</Button>
            <span>Page {page}</span>
            <Button variant="secondary" disabled={!response.next} onClick={() => updateDirectoryParams((next) => {
              next.set('page', String(page + 1));
            }, { replace: false })}>Next</Button>
          </nav>
        )}
      </Card>

      {dialog?.mode === 'details' && (
        <ManagementDialog title="Hospital registration details" description="Review the submitted application and recorded decisions." onClose={() => setDialog(null)}>
          {detail.loading ? <HealthNavInlineLoader label="Loading hospital details…" /> : detail.error ? (
            <div className="platform-hospital__load-error">
              <ManagementNotice variant="error">{detail.error}</ManagementNotice>
              <Button variant="secondary" onClick={() => {
                setDetail({ id: dialog.hospital.id, hospital: null, loading: true, error: '' });
                setDetailRetryCount((current) => current + 1);
              }}>Try again</Button>
            </div>
          ) : detail.hospital && detail.id === dialog.hospital.id ? (
            <>
              <HospitalDetails
                hospital={detail.hospital}
                onDownloadDocument={downloadDocument}
                downloadingDocumentId={documentState.id === detail.hospital.id ? documentState.downloadingId : null}
                documentError={documentState.id === detail.hospital.id ? documentState.error : ''}
              />
              <div className="management-form__footer">
                <Button variant="secondary" onClick={() => setDialog(null)}>Close</Button>
                {detail.hospital.status === 'approved' && detail.hospital.activation_admin_id && (
                  <Button
                    variant="secondary"
                    isLoading={resendingActivation}
                    disabled={resendingActivation}
                    onClick={resendHospitalActivation}
                  >
                    <Mail size={15} aria-hidden="true" />Resend activation
                  </Button>
                )}
                {['pending', 'resubmitted'].includes(detail.hospital.status) && (
                  <Button variant="secondary" onClick={() => { setActionError(''); setDialog({ ...dialog, mode: 'status', hospital: detail.hospital, action: 'begin_review' }); }}>
                    <ClipboardCheck size={15} aria-hidden="true" />Begin review
                  </Button>
                )}
                {['pending', 'under_review', 'resubmitted'].includes(detail.hospital.status) && <>
                  <Button variant="secondary" onClick={() => { setActionError(''); setDialog({ ...dialog, mode: 'status', hospital: detail.hospital, action: 'request_information' }); }}>
                    <FileDown size={15} aria-hidden="true" />Request information
                  </Button>
                  <Button variant="secondary" onClick={() => { setActionError(''); setDialog({ ...dialog, mode: 'status', hospital: detail.hospital, action: 'reject' }); }}>
                    <X size={15} aria-hidden="true" />Reject
                  </Button>
                  <Button onClick={() => { setActionError(''); setDialog({ ...dialog, mode: 'status', hospital: detail.hospital, action: 'approve' }); }}>
                    <Check size={15} aria-hidden="true" />Approve
                  </Button>
                </>}
              </div>
            </>
          ) : null}
        </ManagementDialog>
      )}
      {dialog?.mode === 'status' && (
        <ManagementDialog
          title={{
            begin_review: 'Begin hospital application review?',
            request_information: 'Request additional information?',
            reject: 'Reject hospital application?',
            suspend: 'Suspend hospital?',
            reinstate: 'Reinstate hospital?',
            approve: 'Approve hospital application?',
          }[dialog.action]}
          description="This status change is enforced and recorded by the backend."
          onClose={() => { if (!saving) setDialog(null); }}
        >
          <StatusChangeDialog
            hospital={dialog.hospital}
            action={dialog.action}
            onCancel={() => setDialog(null)}
            onConfirm={confirmStatusChange}
            saving={saving}
            error={actionError}
          />
        </ManagementDialog>
      )}
    </div>
  );
}
