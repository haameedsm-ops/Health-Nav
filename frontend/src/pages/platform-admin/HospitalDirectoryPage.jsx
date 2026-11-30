import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  Check,
  Clock3,
  Eye,
  MapPin,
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
import {
  ManagementDialog,
  ManagementNotice,
  ManagementStat,
} from '../../components/hospital-admin/ManagementPrimitives';
import {
  platformHospitalStatuses,
  platformHospitalTypes,
  readPlatformHospitals,
  savePlatformHospitals,
  PLATFORM_HOSPITALS_STORAGE_KEY,
  PLATFORM_HOSPITALS_UPDATED_EVENT,
} from '../../data/platformHospitalsDemo';
import './platform-hospitals.css';

const statusNames = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
};

function statusVariant(status) {
  return ({ pending: 'warning', approved: 'success', rejected: 'error', suspended: 'neutral' })[status] || 'neutral';
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function HospitalMark({ hospital }) {
  return (
    <span className="platform-hospital__mark" aria-hidden="true">
      {hospital.logo ? <img src={hospital.logo} alt="" /> : <Building2 size={19} />}
    </span>
  );
}

function HospitalDetails({ hospital }) {
  return (
    <div className="platform-hospital-details">
      <div className="platform-hospital-details__heading">
        <HospitalMark hospital={hospital} />
        <div><h3>{hospital.name}</h3><Badge variant={statusVariant(hospital.status)}>{statusNames[hospital.status]}</Badge></div>
      </div>
      <dl>
        <div><dt>Registration ID</dt><dd>{hospital.registrationId}</dd></div>
        <div><dt>Hospital type</dt><dd>{hospital.type}</dd></div>
        <div><dt>Description</dt><dd>{hospital.description}</dd></div>
        <div className="platform-hospital-details__wide"><dt>Address</dt><dd>{hospital.address}, {hospital.city}, {hospital.state} {hospital.pincode}</dd></div>
        <div><dt>Contact email</dt><dd><a href={`mailto:${hospital.email}`}>{hospital.email}</a></dd></div>
        <div><dt>Contact phone</dt><dd><a href={`tel:${hospital.phone.replace(/\s/g, '')}`}>{hospital.phone}</a></dd></div>
        <div><dt>Website</dt><dd>{hospital.website ? <a href={hospital.website} target="_blank" rel="noreferrer">{hospital.website}</a> : 'Not provided'}</dd></div>
        <div><dt>Registration date</dt><dd>{formatDate(hospital.submittedAt)}</dd></div>
        <div><dt>Administrator</dt><dd>{hospital.administratorName} · {hospital.administratorDesignation}</dd></div>
        <div><dt>Administrator email</dt><dd><a href={`mailto:${hospital.administratorEmail}`}>{hospital.administratorEmail}</a></dd></div>
        <div><dt>Administrator phone</dt><dd><a href={`tel:${hospital.administratorPhone.replace(/\s/g, '')}`}>{hospital.administratorPhone}</a></dd></div>
        <div><dt>Registration number</dt><dd>{hospital.registrationNumber}</dd></div>
        <div><dt>Registration type</dt><dd>{hospital.registrationType}</dd></div>
        <div><dt>Established</dt><dd>{hospital.establishedYear}</dd></div>
        <div><dt>Doctors</dt><dd>{hospital.doctorCount}</dd></div>
        <div className="platform-hospital-details__wide"><dt>Departments</dt><dd>{hospital.departments.length ? hospital.departments.join(', ') : 'Not provided'}</dd></div>
        <div className="platform-hospital-details__wide"><dt>Facilities</dt><dd>{hospital.facilities.length ? hospital.facilities.join(', ') : 'Not provided'}</dd></div>
        {hospital.rejectionReason && <div className="platform-hospital-details__wide"><dt>Review note</dt><dd>{hospital.rejectionReason}</dd></div>}
      </dl>
    </div>
  );
}

function StatusChangeDialog({ hospital, action, onCancel, onConfirm, saveError }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const requiresReason = action === 'rejected' || action === 'suspended';
  const actionLabels = {
    approved: hospital.status === 'suspended' ? 'Reinstate hospital' : 'Approve hospital',
    rejected: 'Reject application',
    suspended: 'Suspend hospital',
    pending: 'Return to pending',
  };

  function submit(event) {
    event.preventDefault();
    const trimmedReason = reason.trim();
    if (requiresReason && !trimmedReason) {
      setError(action === 'rejected' ? 'Enter a reason for rejecting this application.' : 'Enter a reason for suspending this hospital.');
      return;
    }
    if (trimmedReason.length > 500) {
      setError('The reason must be 500 characters or fewer.');
      return;
    }
    setSaving(true);
    if (!onConfirm(action, trimmedReason)) setSaving(false);
  }

  return (
    <form className="platform-hospital-form" onSubmit={submit} noValidate>
      <p className="platform-hospital-form__summary">
        Confirm the status change for <strong>{hospital.name}</strong>. This updates the fictional platform directory only.
      </p>
      {saveError && <ManagementNotice variant="error">{saveError}</ManagementNotice>}
      {requiresReason && (
        <div className="platform-hospital-form__field">
          <label className="ui-field__label" htmlFor="hospital-status-reason">Reason <span aria-hidden="true">*</span></label>
          <textarea
            id="hospital-status-reason"
            className="management-form__textarea"
            rows="4"
            maxLength={500}
            value={reason}
            onChange={(event) => { setReason(event.target.value); setError(''); }}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? 'hospital-status-reason-error' : undefined}
            required
          />
          {error && <span id="hospital-status-reason-error" className="ui-field__error" role="alert">{error}</span>}
        </div>
      )}
      <div className="management-form__footer">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="submit" isLoading={saving} disabled={saving}>{actionLabels[action]}</Button>
      </div>
    </form>
  );
}

function HospitalActions({ hospital, onView, onStatus }) {
  return (
    <div className="platform-hospital__actions" aria-label={`Actions for ${hospital.name}`}>
      <Button variant="ghost" size="sm" onClick={onView} aria-label={`View ${hospital.name}`}><Eye size={14} aria-hidden="true" />View</Button>
      {hospital.status === 'pending' && <>
        <Button variant="ghost" size="sm" onClick={() => onStatus('approved')} aria-label={`Approve ${hospital.name}`}><Check size={14} aria-hidden="true" />Approve</Button>
        <Button variant="ghost" size="sm" className="platform-hospital__action-danger" onClick={() => onStatus('rejected')} aria-label={`Reject ${hospital.name}`}><X size={14} aria-hidden="true" />Reject</Button>
      </>}
      {hospital.status === 'approved' && <Button variant="ghost" size="sm" className="platform-hospital__action-danger" onClick={() => onStatus('suspended')} aria-label={`Suspend ${hospital.name}`}><ShieldOff size={14} aria-hidden="true" />Suspend</Button>}
      {hospital.status === 'suspended' && <Button variant="ghost" size="sm" onClick={() => onStatus('approved')} aria-label={`Reinstate ${hospital.name}`}><ShieldCheck size={14} aria-hidden="true" />Reinstate</Button>}
      {hospital.status === 'rejected' && <Button variant="ghost" size="sm" onClick={() => onStatus('pending')} aria-label={`Reopen ${hospital.name}`}><Clock3 size={14} aria-hidden="true" />Reopen</Button>}
    </div>
  );
}

function StatCards({ hospitals }) {
  const count = (status) => hospitals.filter((hospital) => hospital.status === status).length;
  const stats = [
    { label: 'Total hospitals', value: hospitals.length, icon: Building2, tone: 'teal' },
    { label: 'Approved', value: count('approved'), icon: Check, tone: 'green' },
    { label: 'Pending', value: count('pending'), icon: Clock3, tone: 'amber' },
    { label: 'Rejected', value: count('rejected'), icon: X, tone: 'blue' },
    { label: 'Suspended', value: count('suspended'), icon: ShieldOff, tone: 'amber' },
  ];
  return <section className="platform-hospital__stats" aria-label="Hospital statistics">{stats.map((stat) => <ManagementStat key={stat.label} {...stat} />)}</section>;
}

function useHospitalDirectory(approvalsOnly) {
  const initial = useMemo(() => readPlatformHospitals(), []);
  const [hospitals, setHospitals] = useState(initial.records);
  const [storageError, setStorageError] = useState(initial.error);
  const [message, setMessage] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [status, setStatus] = useState(searchParams.get('status') || (approvalsOnly ? 'pending' : ''));
  const [type, setType] = useState(searchParams.get('type') || '');
  const [sort, setSort] = useState('newest');
  const [dialog, setDialog] = useState(null);

  useEffect(() => {
    const updateHospitals = (event) => setHospitals(event.detail || readPlatformHospitals().records);
    const handleStorage = (event) => {
      if (!event.key || event.key === PLATFORM_HOSPITALS_STORAGE_KEY) updateHospitals();
    };
    window.addEventListener(PLATFORM_HOSPITALS_UPDATED_EVENT, updateHospitals);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(PLATFORM_HOSPITALS_UPDATED_EVENT, updateHospitals);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const filtered = useMemo(() => hospitals.filter((hospital) => {
    const query = search.trim().toLocaleLowerCase();
    const matchesText = !query || [
      hospital.name, hospital.registrationId, hospital.email, hospital.city, hospital.state, hospital.address,
    ].some((value) => value.toLocaleLowerCase().includes(query));
    return matchesText && (!status || hospital.status === status) && (!type || hospital.type === type);
  }).sort((a, b) => {
    if (sort === 'name-asc') return a.name.localeCompare(b.name);
    if (sort === 'name-desc') return b.name.localeCompare(a.name);
    if (sort === 'oldest') return new Date(a.submittedAt) - new Date(b.submittedAt);
    if (sort === 'status') return statusNames[a.status].localeCompare(statusNames[b.status]) || a.name.localeCompare(b.name);
    return new Date(b.submittedAt) - new Date(a.submittedAt);
  }), [hospitals, search, status, type, sort]);

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (search.trim()) next.set('search', search.trim());
    else next.delete('search');
    if (status) next.set('status', status);
    else next.delete('status');
    if (type) next.set('type', type);
    else next.delete('type');
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true });
  }, [search, status, type, searchParams, setSearchParams]);

  const closeDialog = useCallback(() => setDialog(null), []);

  function persist(next, success) {
    try {
      savePlatformHospitals(next);
      setHospitals(next);
      setStorageError('');
      setMessage(success);
      return true;
    } catch {
      setStorageError('Could not save hospital records to browser storage. Check browser storage settings and try again.');
      setMessage('');
      return false;
    }
  }

  function updateStatus(hospital, nextStatus, reason) {
    const current = hospitals.find((item) => item.id === hospital.id);
    if (!current) return false;
    const now = new Date().toISOString();
    const statusDetail = reason || ({
      approved: 'Hospital application approved.',
      pending: 'Application returned to pending review.',
      rejected: 'Hospital application rejected.',
      suspended: 'Hospital directory access suspended.',
    })[nextStatus];
    const updated = {
      ...current,
      status: nextStatus,
      active: nextStatus === 'approved',
      rejectionReason: nextStatus === 'rejected' || nextStatus === 'suspended' ? reason : '',
      statusHistory: [...current.statusHistory, { status: nextStatus, date: now, detail: statusDetail }],
    };
    const saved = persist(
      hospitals.map((item) => item.id === current.id ? updated : item),
      `${current.name} status changed to ${statusNames[nextStatus]}.`,
    );
    if (saved) setDialog(null);
    return saved;
  }

  function clearFilters() {
    setSearch('');
    setStatus(approvalsOnly ? '' : '');
    setType('');
  }

  return {
    hospitals, storageError, message, search, setSearch, status, setStatus, type, setType, sort, setSort,
    filtered, dialog, setDialog, closeDialog, updateStatus, clearFilters, approvalsOnly,
  };
}

function DirectoryTable({ hospitals, onView, onStatus }) {
  return (
    <div className="platform-hospital__table-wrap">
      <table className="platform-hospital__table">
        <thead><tr>
          <th scope="col">Hospital</th>
          <th scope="col">Registration ID</th>
          <th scope="col">Type</th>
          <th scope="col">Location</th>
          <th scope="col">Contact</th>
          <th scope="col">Administrator</th>
          <th scope="col">Registered</th>
          <th scope="col">Status</th>
          <th scope="col">Actions</th>
        </tr></thead>
        <tbody>
          {hospitals.map((hospital) => (
            <tr key={hospital.id}>
              <td><div className="platform-hospital__identity"><HospitalMark hospital={hospital} /><strong>{hospital.name}</strong></div></td>
              <td>{hospital.registrationId}</td>
              <td>{hospital.type}</td>
              <td>{hospital.city}, {hospital.state}</td>
              <td><a href={`mailto:${hospital.email}`}>{hospital.email}</a><span>{hospital.phone}</span></td>
              <td>{hospital.administratorName}</td>
              <td>{formatDate(hospital.submittedAt)}</td>
              <td><Badge variant={statusVariant(hospital.status)}>{statusNames[hospital.status]}</Badge></td>
              <td><HospitalActions hospital={hospital} onView={() => onView(hospital)} onStatus={(next) => onStatus(hospital, next)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="platform-hospital__mobile-list">
        {hospitals.map((hospital) => (
          <article className="platform-hospital__mobile-card" key={hospital.id}>
            <div className="platform-hospital__mobile-heading">
              <div className="platform-hospital__identity"><HospitalMark hospital={hospital} /><div><strong>{hospital.name}</strong><span>{hospital.registrationId}</span></div></div>
              <Badge variant={statusVariant(hospital.status)}>{statusNames[hospital.status]}</Badge>
            </div>
            <p className="platform-hospital__location"><MapPin size={14} aria-hidden="true" />{hospital.city}, {hospital.state} · {hospital.type}</p>
            <dl>
              <div><dt>Contact</dt><dd><a href={`mailto:${hospital.email}`}>{hospital.email}</a><span>{hospital.phone}</span></dd></div>
              <div><dt>Administrator</dt><dd>{hospital.administratorName}</dd></div>
              <div><dt>Registered</dt><dd>{formatDate(hospital.submittedAt)}</dd></div>
            </dl>
            <HospitalActions hospital={hospital} onView={() => onView(hospital)} onStatus={(next) => onStatus(hospital, next)} />
          </article>
        ))}
      </div>
    </div>
  );
}

export function PlatformHospitalDirectoryPage() {
  const directory = useHospitalDirectory(false);
  return <HospitalDirectoryView {...directory} />;
}

export function PlatformHospitalApprovalsPage() {
  const directory = useHospitalDirectory(true);
  return <HospitalDirectoryView {...directory} approvalsOnly />;
}

function HospitalDirectoryView({
  hospitals, storageError, message, search, setSearch, status, setStatus, type, setType, sort, setSort,
  filtered, dialog, setDialog, closeDialog, updateStatus, clearFilters, approvalsOnly,
}) {
  const [statusIntent, setStatusIntent] = useState(null);
  const hasFilters = Boolean(search || status || type);
  const pendingCount = hospitals.filter((hospital) => hospital.status === 'pending').length;
  const stats = approvalsOnly ? [] : <StatCards hospitals={hospitals} />;
  const pageTitle = approvalsOnly ? 'Hospital Approvals' : 'Hospital Directory';
  const description = approvalsOnly
    ? 'Review submitted hospital applications and manage their platform status.'
    : 'Search and manage hospital registrations across the HealthNav demo platform.';

  function requestStatus(hospital, nextStatus) {
    setStatusIntent({ hospital, nextStatus });
  }

  function confirmStatus(nextStatus, reason) {
    const saved = updateStatus(statusIntent.hospital, nextStatus, reason);
    if (saved) setStatusIntent(null);
    return saved;
  }

  function statusUpdateFromDetails(hospital, nextStatus) {
    setDialog(null);
    setStatusIntent({ hospital, nextStatus });
  }

  return (
    <div className="platform-hospital">
      <PageHeader title={pageTitle} description={description} className="platform-hospital__header" />
      <ManagementNotice>Fictional demo directory. No real hospital application or verification takes place.</ManagementNotice>
      {storageError && <ManagementNotice variant="error">{storageError}</ManagementNotice>}
      {message && <ManagementNotice variant="success">{message}</ManagementNotice>}
      {stats}
      <Card className="platform-hospital__directory">
        <div className="platform-hospital__directory-heading">
          <div><h2>{approvalsOnly ? 'Applications for review' : 'Registered hospitals'}</h2><p>{filtered.length} {filtered.length === 1 ? 'hospital' : 'hospitals'} found{approvalsOnly ? ` · ${pendingCount} pending review` : ''}</p></div>
          {hasFilters && <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>}
        </div>
        <div className="platform-hospital__filters">
          <Input id={approvalsOnly ? 'approval-search' : 'hospital-search'} label="Search hospitals" placeholder="Name, ID, email, or location" icon={Search} value={search} onChange={(event) => setSearch(event.target.value)} />
          <div className="management-filter"><label htmlFor="platform-hospital-status" className="ui-field__label">Status</label><select id="platform-hospital-status" className="management-select" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{platformHospitalStatuses.map((value) => <option value={value} key={value}>{statusNames[value]}</option>)}</select></div>
          <div className="management-filter"><label htmlFor="platform-hospital-type" className="ui-field__label">Hospital type</label><select id="platform-hospital-type" className="management-select" value={type} onChange={(event) => setType(event.target.value)}><option value="">All types</option>{platformHospitalTypes.map((value) => <option key={value}>{value}</option>)}</select></div>
          {!approvalsOnly && <div className="management-filter"><label htmlFor="platform-hospital-sort" className="ui-field__label">Sort by</label><select id="platform-hospital-sort" className="management-select" value={sort} onChange={(event) => setSort(event.target.value)}><option value="newest">Registration date: newest</option><option value="oldest">Registration date: oldest</option><option value="name-asc">Hospital name: A–Z</option><option value="name-desc">Hospital name: Z–A</option><option value="status">Status</option></select></div>}
        </div>
        {filtered.length ? (
          <DirectoryTable hospitals={filtered} onView={(hospital) => setDialog({ mode: 'details', hospital })} onStatus={requestStatus} />
        ) : (
          <EmptyState
            icon={Search}
            title={hospitals.length ? 'No hospitals match these filters' : 'No hospital records yet'}
            description={hospitals.length ? 'Try another search or clear the current filters.' : 'Fictional demo applications will appear here when available.'}
            action={hasFilters ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button> : undefined}
          />
        )}
      </Card>
      {dialog?.mode === 'details' && (
        <ManagementDialog title="Hospital application details" description="Review fictional registration information." onClose={closeDialog}>
          <HospitalDetails hospital={dialog.hospital} />
          <div className="management-form__footer">
            <Button variant="secondary" onClick={closeDialog}>Close</Button>
            {dialog.hospital.status === 'pending' && <>
              <Button variant="secondary" onClick={() => statusUpdateFromDetails(dialog.hospital, 'rejected')}><X size={15} aria-hidden="true" />Reject</Button>
              <Button onClick={() => statusUpdateFromDetails(dialog.hospital, 'approved')}><Check size={15} aria-hidden="true" />Approve</Button>
            </>}
            {dialog.hospital.status === 'approved' && <Button variant="secondary" onClick={() => statusUpdateFromDetails(dialog.hospital, 'suspended')}><ShieldOff size={15} aria-hidden="true" />Suspend</Button>}
            {dialog.hospital.status === 'suspended' && <Button onClick={() => statusUpdateFromDetails(dialog.hospital, 'approved')}><ShieldCheck size={15} aria-hidden="true" />Reinstate</Button>}
            {dialog.hospital.status === 'rejected' && <Button onClick={() => statusUpdateFromDetails(dialog.hospital, 'pending')}><Clock3 size={15} aria-hidden="true" />Reopen review</Button>}
          </div>
        </ManagementDialog>
      )}
      {statusIntent && (
        <ManagementDialog
          title={statusIntent.nextStatus === 'rejected' ? 'Reject hospital application?' : statusIntent.nextStatus === 'suspended' ? 'Suspend hospital?' : statusIntent.nextStatus === 'pending' ? 'Reopen application?' : statusIntent.hospital.status === 'suspended' ? 'Reinstate hospital?' : 'Approve hospital?'}
          description="Confirm this status change for the demo directory."
          onClose={() => setStatusIntent(null)}
        >
          <StatusChangeDialog hospital={statusIntent.hospital} action={statusIntent.nextStatus} onCancel={() => setStatusIntent(null)} onConfirm={confirmStatus} saveError={storageError} />
        </ManagementDialog>
      )}
    </div>
  );
}
