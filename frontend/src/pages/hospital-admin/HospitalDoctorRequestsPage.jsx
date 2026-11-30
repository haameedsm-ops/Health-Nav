import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Check,
  CircleUserRound,
  ClipboardList,
  Clock3,
  Search,
  UserRoundCheck,
  UserRoundX,
  X,
} from 'lucide-react';
import useAuth from '../../auth/useAuth';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import PageHeader from '../../components/ui/PageHeader';
import {
  ManagementDialog,
  ManagementNotice,
  ManagementStat,
} from '../../components/hospital-admin/ManagementPrimitives';
import {
  decideHospitalDoctorRequest,
  listHospitalDoctorRequests,
} from '../../services/hospitalService';
import { getApiErrorMessage } from '../../services/apiErrors';
import './hospital-management.css';

const PAGE_SIZE = 100;

function getStatusLabel(status) {
  if (!status) return 'Unknown';
  return status[0].toUpperCase() + status.slice(1);
}

function getStatusVariant(status) {
  if (status === 'approved') return 'success';
  if (status === 'rejected') return 'error';
  if (status === 'pending') return 'warning';
  return 'neutral';
}

function getInitials(name = '') {
  return name
    .replace(/^Dr\.?\s*/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

function formatSubmittedDate(date) {
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime())
    ? 'Date unavailable'
    : parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function normalizeRequest(request) {
  return {
    ...request,
    name: request.doctor_name || 'Doctor',
    email: request.doctor_email || '',
    phone: request.doctor_phone || '',
    specialization: request.specialization || 'Not specified',
    department: request.department_name || 'Not specified',
    qualification: request.qualifications || 'Not specified',
    experience: request.experience_years ?? 0,
    submittedAt: request.requested_at,
    rejectionReason: request.rejection_reason || '',
  };
}

function RequestAvatar({ request }) {
  return (
    <span className="doctor-requests__avatar doctor-requests__avatar--initials" aria-hidden="true">
      {getInitials(request.name) || <CircleUserRound size={20} />}
    </span>
  );
}

function RequestActions({ request, onView, onApprove, onReject, disabled }) {
  return (
    <div className="doctor-requests__actions" aria-label={`Actions for ${request.name}`}>
      <Button variant="ghost" size="sm" onClick={onView} aria-label={`View ${request.name} application`}>View</Button>
      {request.status === 'pending' && (
        <>
          <Button variant="ghost" size="sm" onClick={onApprove} disabled={disabled} aria-label={`Approve ${request.name}`}>Approve</Button>
          <Button variant="ghost" size="sm" className="doctor-requests__reject" onClick={onReject} disabled={disabled} aria-label={`Reject ${request.name}`}>Reject</Button>
        </>
      )}
    </div>
  );
}

function RequestDetails({ request }) {
  return (
    <div className="management-details doctor-requests__details">
      <div className="management-details__heading">
        <RequestAvatar request={request} />
        <div>
          <h3>{request.name}</h3>
          <Badge variant={getStatusVariant(request.status)}>{getStatusLabel(request.status)}</Badge>
        </div>
      </div>
      <dl>
        <div><dt>Email</dt><dd>{request.email ? <a href={`mailto:${request.email}`}>{request.email}</a> : 'Not provided'}</dd></div>
        <div><dt>Phone</dt><dd>{request.phone ? <a href={`tel:${request.phone.replace(/\s/g, '')}`}>{request.phone}</a> : 'Not provided'}</dd></div>
        <div><dt>Specialization</dt><dd>{request.specialization}</dd></div>
        <div><dt>Requested department</dt><dd>{request.department}</dd></div>
        <div><dt>Designation</dt><dd>{request.designation || 'Not specified'}</dd></div>
        <div className="management-details__wide"><dt>Qualifications</dt><dd>{request.qualification}</dd></div>
        <div><dt>Medical registration number</dt><dd>{request.registration_number || 'Not provided'}</dd></div>
        <div><dt>Experience</dt><dd>{request.experience} {request.experience === 1 ? 'year' : 'years'}</dd></div>
        <div><dt>Submitted</dt><dd>{formatSubmittedDate(request.submittedAt)}</dd></div>
        {request.reviewed_at && <div><dt>Reviewed</dt><dd>{formatSubmittedDate(request.reviewed_at)}</dd></div>}
        {request.status === 'rejected' && (
          <div className="management-details__wide doctor-requests__rejection">
            <dt>Rejection reason</dt><dd>{request.rejectionReason || 'No reason recorded.'}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function RejectRequestForm({ request, onCancel, onConfirm, saving, error }) {
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState('');

  function submit(event) {
    event.preventDefault();
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setValidationError('Enter a reason before confirming rejection.');
      return;
    }
    if (trimmedReason.length > 2000) {
      setValidationError('The rejection reason must be 2,000 characters or fewer.');
      return;
    }
    onConfirm(trimmedReason);
  }

  return (
    <form className="management-form" onSubmit={submit}>
      <p className="doctor-requests__confirm-copy">
        This will reject <strong>{request.name}</strong>’s affiliation request.
      </p>
      <div className="management-form__field management-form__field--wide">
        <label className="ui-field__label" htmlFor="doctor-request-rejection-reason">Rejection reason <span aria-hidden="true">*</span></label>
        <textarea
          id="doctor-request-rejection-reason"
          className="management-form__textarea"
          rows="4"
          maxLength={2000}
          value={reason}
          onChange={(event) => { setReason(event.target.value); setValidationError(''); }}
          required
          aria-invalid={Boolean(validationError || error) || undefined}
          aria-describedby={validationError ? 'doctor-request-rejection-error' : undefined}
        />
        {validationError && <span id="doctor-request-rejection-error" className="ui-field__error" role="alert">{validationError}</span>}
        {error && <span className="ui-field__error" role="alert">{error}</span>}
      </div>
      <div className="management-form__footer">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="submit" isLoading={saving} disabled={saving}><X size={16} aria-hidden="true" />Confirm rejection</Button>
      </div>
    </form>
  );
}

export default function HospitalDoctorRequestsPage() {
  const { user } = useAuth();
  const memberships = useMemo(
    () => (user?.hospital_memberships || []).filter(
      (membership) => membership.status === 'active' && membership.hospital_status === 'approved',
    ),
    [user],
  );
  const [hospitalId, setHospitalId] = useState(() => String(memberships[0]?.hospital_id || ''));
  const selectedHospitalId = memberships.some((membership) => String(membership.hospital_id) === hospitalId)
    ? hospitalId
    : String(memberships[0]?.hospital_id || '');
  const [requests, setRequests] = useState([]);
  const [counts, setCounts] = useState({ all: 0, pending: 0, approved: 0, rejected: 0 });
  const [nextPage, setNextPage] = useState(null);
  const [previousPage, setPreviousPage] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [message, setMessage] = useState('');
  const [savingRequestId, setSavingRequestId] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [dialog, setDialog] = useState(null);

  const loadRequests = useCallback(async (signal) => {
    if (!selectedHospitalId) return;
    try {
      const [list, all, pending, approved, rejected] = await Promise.all([
        listHospitalDoctorRequests(
          selectedHospitalId,
          { page, page_size: PAGE_SIZE, ...(statusFilter ? { status: statusFilter } : {}) },
          { signal },
        ),
        listHospitalDoctorRequests(selectedHospitalId, { page_size: 1 }, { signal }),
        listHospitalDoctorRequests(selectedHospitalId, { status: 'pending', page_size: 1 }, { signal }),
        listHospitalDoctorRequests(selectedHospitalId, { status: 'approved', page_size: 1 }, { signal }),
        listHospitalDoctorRequests(selectedHospitalId, { status: 'rejected', page_size: 1 }, { signal }),
      ]);
      setLoadError('');
      setRequests(list.results.map(normalizeRequest));
      setNextPage(list.next);
      setPreviousPage(list.previous);
      setCounts({
        all: all.count,
        pending: pending.count,
        approved: approved.count,
        rejected: rejected.count,
      });
    } catch (error) {
      if (error.name !== 'CanceledError' && error.name !== 'AbortError') {
        setLoadError(getApiErrorMessage(error, 'Doctor affiliation requests could not be loaded.'));
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [selectedHospitalId, page, statusFilter]);

  useEffect(() => {
    if (!selectedHospitalId) return undefined;
    const controller = new AbortController();
    loadRequests(controller.signal);
    return () => {
      controller.abort();
    };
  }, [selectedHospitalId, loadRequests]);

  const departments = useMemo(
    () => [...new Set(requests.map((request) => request.department).filter((department) => department !== 'Not specified'))]
      .sort((a, b) => a.localeCompare(b)),
    [requests],
  );
  const matchingRequests = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return requests.filter((request) => {
      const matchesQuery = !query || [request.name, request.email, request.specialization]
        .some((value) => value.toLocaleLowerCase().includes(query));
      const matchesDepartment = !departmentFilter || request.department === departmentFilter;
      return matchesQuery && matchesDepartment;
    });
  }, [requests, search, departmentFilter]);
  const hasFilters = Boolean(search || statusFilter || departmentFilter);

  function clearFilters() {
    setSearch('');
    if (statusFilter) setLoading(true);
    setStatusFilter('');
    setDepartmentFilter('');
    setPage(1);
  }

  async function submitDecision(decision, request, reason = '') {
    setSavingRequestId(request.id);
    setActionError('');
    setMessage('');
    try {
      await decideHospitalDoctorRequest(selectedHospitalId, request.id, decision, reason);
      setDialog(null);
      setMessage(decision === 'approve'
        ? `${request.name}’s affiliation request was approved.`
        : `${request.name}’s affiliation request was rejected.`);
      await loadRequests();
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'The affiliation request could not be updated.'));
    } finally {
      setSavingRequestId(null);
    }
  }

  const stats = [
    { label: 'Total requests', value: counts.all, icon: ClipboardList, tone: 'teal' },
    { label: 'Pending requests', value: counts.pending, icon: Clock3, tone: 'amber' },
    { label: 'Approved requests', value: counts.approved, icon: UserRoundCheck, tone: 'green' },
    { label: 'Rejected requests', value: counts.rejected, icon: UserRoundX, tone: 'blue' },
  ];

  if (!memberships.length) {
    return (
      <div className="hospital-management doctor-requests">
        <PageHeader
          title="Doctor Affiliation Requests"
          description="Review doctors’ requests to join your approved hospital."
          className="hospital-management__header"
        />
        <ManagementNotice>
          An active hospital administrator membership at an approved hospital is required to review doctor affiliation requests.
        </ManagementNotice>
      </div>
    );
  }

  return (
    <div className="hospital-management doctor-requests">
      <PageHeader
        title="Doctor Affiliation Requests"
        description="Review doctors requesting affiliation with your hospital."
        className="hospital-management__header"
      />
      {memberships.length > 1 && (
        <div className="management-filter doctor-requests__hospital-select">
          <label htmlFor="doctor-request-hospital" className="ui-field__label">Hospital</label>
          <select
            id="doctor-request-hospital"
            className="management-select"
            value={selectedHospitalId}
            onChange={(event) => {
              setRequests([]);
              setCounts({ all: 0, pending: 0, approved: 0, rejected: 0 });
              setHospitalId(event.target.value);
              setLoading(true);
              setPage(1);
              setDialog(null);
              setMessage('');
              setActionError('');
            }}
          >
            {memberships.map((membership) => (
              <option key={membership.hospital_id} value={membership.hospital_id}>{membership.hospital_name}</option>
            ))}
          </select>
        </div>
      )}
      {loadError && (
        <ManagementNotice variant="error">
          {loadError} <Button variant="ghost" size="sm" onClick={() => { setLoading(true); loadRequests(); }}>Retry</Button>
        </ManagementNotice>
      )}
      {actionError && <ManagementNotice variant="error">{actionError}</ManagementNotice>}
      {message && <ManagementNotice variant="success">{message}</ManagementNotice>}

      <section className="hospital-management__stats" aria-label="Doctor request statistics">
        {stats.map((stat) => <ManagementStat key={stat.label} {...stat} />)}
      </section>

      <Card className="hospital-management__directory">
        <div className="hospital-management__directory-heading">
          <div>
            <h2>Affiliation request directory</h2>
            <p>{loading ? 'Loading requests…' : `${matchingRequests.length} ${matchingRequests.length === 1 ? 'request' : 'requests'} on this page`}</p>
          </div>
          {hasFilters && <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>}
        </div>
        <div className="hospital-management__filters hospital-management__filters--three doctor-requests__filters">
          <Input
            id="doctor-request-search"
            label="Search requests"
            placeholder="Name, email, or specialization"
            icon={Search}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              if (page !== 1) setLoading(true);
              setPage(1);
            }}
          />
          <div className="management-filter">
            <label htmlFor="doctor-request-status" className="ui-field__label">Status</label>
            <select id="doctor-request-status" className="management-select" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setLoading(true); setPage(1); }}>
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="revoked">Withdrawn</option>
            </select>
          </div>
          <div className="management-filter">
            <label htmlFor="doctor-request-department" className="ui-field__label">Department</label>
            <select id="doctor-request-department" className="management-select" value={departmentFilter} onChange={(event) => {
              setDepartmentFilter(event.target.value);
              if (page !== 1) setLoading(true);
              setPage(1);
            }}>
              <option value="">All departments</option>
              {departments.map((department) => <option key={department}>{department}</option>)}
            </select>
          </div>
        </div>

        {loading && !requests.length ? (
          <p role="status">Loading doctor affiliation requests…</p>
        ) : loadError ? (
          <EmptyState icon={Search} title="Requests unavailable" description="Retry to load the hospital’s affiliation requests." />
        ) : matchingRequests.length ? (
          <>
            <div className="doctor-requests__table-wrap">
              <table className="doctor-requests__table">
                <thead>
                  <tr>
                    <th scope="col">Doctor</th>
                    <th scope="col">Contact</th>
                    <th scope="col">Requested role</th>
                    <th scope="col">Qualifications</th>
                    <th scope="col">Experience</th>
                    <th scope="col">Submitted</th>
                    <th scope="col">Status</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {matchingRequests.map((request) => (
                    <tr key={request.id}>
                      <td><div className="doctor-requests__person"><RequestAvatar request={request} /><strong>{request.name}</strong></div></td>
                      <td>{request.email ? <a href={`mailto:${request.email}`}>{request.email}</a> : '—'}<span>{request.phone || '—'}</span></td>
                      <td><strong>{request.specialization}</strong><span>{request.department}</span></td>
                      <td>{request.qualification}</td>
                      <td>{request.experience} yrs</td>
                      <td>{formatSubmittedDate(request.submittedAt)}</td>
                      <td><Badge variant={getStatusVariant(request.status)}>{getStatusLabel(request.status)}</Badge></td>
                      <td>
                        <RequestActions
                          request={request}
                          disabled={savingRequestId === request.id}
                          onView={() => setDialog({ mode: 'details', request })}
                          onApprove={() => setDialog({ mode: 'approve', request })}
                          onReject={() => setDialog({ mode: 'reject', request })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="doctor-requests__mobile-list">
              {matchingRequests.map((request) => (
                <article className="doctor-requests__mobile-card" key={request.id}>
                  <div className="doctor-requests__mobile-heading">
                    <div className="doctor-requests__person"><RequestAvatar request={request} /><div><strong>{request.name}</strong><span>{request.specialization} · {request.department}</span></div></div>
                    <Badge variant={getStatusVariant(request.status)}>{getStatusLabel(request.status)}</Badge>
                  </div>
                  <dl>
                    <div><dt>Qualification</dt><dd>{request.qualification}</dd></div>
                    <div><dt>Experience</dt><dd>{request.experience} years</dd></div>
                    <div><dt>Submitted</dt><dd>{formatSubmittedDate(request.submittedAt)}</dd></div>
                    <div><dt>Contact</dt><dd>{request.email ? <a href={`mailto:${request.email}`}>{request.email}</a> : '—'}<span>{request.phone || '—'}</span></dd></div>
                  </dl>
                  <RequestActions
                    request={request}
                    disabled={savingRequestId === request.id}
                    onView={() => setDialog({ mode: 'details', request })}
                    onApprove={() => setDialog({ mode: 'approve', request })}
                    onReject={() => setDialog({ mode: 'reject', request })}
                  />
                </article>
              ))}
            </div>
          </>
        ) : (
          <EmptyState
            icon={Search}
            title={requests.length ? 'No requests match these filters' : 'No doctor affiliation requests'}
            description={requests.length ? 'Try another search or clear the current filters.' : 'New requests from doctors will appear here.'}
            action={hasFilters ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button> : undefined}
          />
        )}
        {!loading && (nextPage || previousPage) && (
          <div className="management-form__footer">
            <Button variant="secondary" disabled={!previousPage} onClick={() => { setLoading(true); setPage((current) => Math.max(1, current - 1)); }}>Previous</Button>
            <span>Page {page}</span>
            <Button variant="secondary" disabled={!nextPage} onClick={() => { setLoading(true); setPage((current) => current + 1); }}>Next</Button>
          </div>
        )}
      </Card>

      {dialog?.mode === 'details' && (
        <ManagementDialog title="Doctor affiliation details" description="Details submitted with this hospital affiliation request." onClose={() => setDialog(null)}>
          <RequestDetails request={dialog.request} />
          <div className="management-form__footer">
            <Button variant="secondary" onClick={() => setDialog(null)}>Close</Button>
            {dialog.request.status === 'pending' && <Button onClick={() => setDialog({ mode: 'approve', request: dialog.request })}><Check size={16} aria-hidden="true" />Approve request</Button>}
            {dialog.request.status === 'pending' && <Button variant="secondary" onClick={() => setDialog({ mode: 'reject', request: dialog.request })}><X size={16} aria-hidden="true" />Reject request</Button>}
          </div>
        </ManagementDialog>
      )}
      {dialog?.mode === 'approve' && (
        <ManagementDialog title="Approve affiliation request?" description="This approves the doctor’s affiliation with this hospital." onClose={() => setDialog(null)}>
          <div className="doctor-requests__confirm">
            <span className="doctor-requests__confirm-icon"><BadgeCheck size={22} aria-hidden="true" /></span>
            <p><strong>{dialog.request.name}</strong> will be linked to this hospital. Approval does not verify the doctor or guarantee public listing; platform verification rules still apply.</p>
          </div>
          {actionError && <ManagementNotice variant="error">{actionError}</ManagementNotice>}
          <div className="management-form__footer">
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={savingRequestId === dialog.request.id}>Cancel</Button>
            <Button isLoading={savingRequestId === dialog.request.id} onClick={() => submitDecision('approve', dialog.request)}><Check size={16} aria-hidden="true" />Confirm approval</Button>
          </div>
        </ManagementDialog>
      )}
      {dialog?.mode === 'reject' && (
        <ManagementDialog title="Reject affiliation request?" description="Provide a reason before confirming this decision." onClose={() => setDialog(null)}>
          <RejectRequestForm
            request={dialog.request}
            saving={savingRequestId === dialog.request.id}
            error={actionError}
            onCancel={() => setDialog(null)}
            onConfirm={(reason) => submitDecision('reject', dialog.request, reason)}
          />
        </ManagementDialog>
      )}
    </div>
  );
}
