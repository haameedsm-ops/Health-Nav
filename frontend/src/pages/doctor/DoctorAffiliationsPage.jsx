import { useCallback, useEffect, useState } from 'react';
import { Building2, MapPin, Plus, RotateCw, X } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavInlineLoader } from '../../components/common/HealthNavLoading';
import { ManagementNotice } from '../../components/hospital-admin/ManagementPrimitives';
import { getApiErrorMessage } from '../../services/apiErrors';
import { listAllHospitals, listPublicHospitalDepartments } from '../../services/hospitalService';
import {
  cancelHospitalAffiliation,
  listAllMyAffiliations,
  listMyDoctorInvitations,
  requestHospitalAffiliationEnd,
  respondToHospitalAffiliationEnd,
  requestHospitalAffiliation,
  respondToDoctorInvitation,
} from '../../services/doctorPortalService';
import './doctor-portal-pages.css';

const statusNames = {
  pending: 'Pending review',
  accepted: 'Accepted',
  rejected: 'Rejected',
  expired: 'Expired',
  cancelled: 'Cancelled',
  approved: 'Approved',
  revoked: 'Cancelled',
  ending_requested: 'Ending requested',
  ending_disputed: 'Ending disputed',
};

function statusVariant(status) {
  return ({
    pending: 'warning',
    accepted: 'success',
    approved: 'success',
    rejected: 'error',
    revoked: 'neutral',
    ending_requested: 'warning',
    ending_disputed: 'error',
  })[status] || 'neutral';
}

function affiliationStatusLabel(affiliation) {
  if (affiliation.status === 'revoked' && affiliation.ending_resolved_at) return 'Ended';
  return statusNames[affiliation.status] || affiliation.status;
}

function dateLabel(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function DoctorAffiliationsPage() {
  const [affiliations, setAffiliations] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [hospitalId, setHospitalId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [designation, setDesignation] = useState('');
  const [loading, setLoading] = useState(true);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [endingReasons, setEndingReasons] = useState({});
  const [retry, setRetry] = useState(0);
  const eligibleHospitals = hospitals.filter((hospital) => !affiliations.some(
    (affiliation) => affiliation.hospital_id === hospital.id
      && ['pending', 'approved'].includes(affiliation.status),
  ));

  const load = useCallback(async (signal) => {
    try {
      const [affiliationData, hospitalData, invitationData] = await Promise.all([
        listAllMyAffiliations({ signal }),
        listAllHospitals({}, { signal }),
        listMyDoctorInvitations({}, { signal }),
      ]);
      if (!signal.aborted) {
        setAffiliations(affiliationData.results);
        setHospitals(hospitalData.results);
        setInvitations(invitationData.results);
      }
    } catch (requestError) {
      if (!signal.aborted) setError(getApiErrorMessage(requestError, 'Unable to load hospital affiliations.'));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  function reloadAffiliations() {
    setLoading(true);
    setError('');
    setRetry((value) => value + 1);
  }

  async function requestEnd(affiliation) {
    const reason = (endingReasons[affiliation.id] || '').trim();
    if (!reason) {
      setFormError('Enter a reason before requesting to end this affiliation.');
      return;
    }
    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      await requestHospitalAffiliationEnd(affiliation.id, reason);
      setNotice(`Your request to end the ${affiliation.hospital_name} affiliation was sent.`);
      const updated = await listAllMyAffiliations();
      setAffiliations(updated.results);
    } catch (requestError) {
      setFormError(getApiErrorMessage(requestError, 'Unable to request this affiliation ending.'));
    } finally {
      setSaving(false);
    }
  }

  async function respondToEnd(affiliation, action) {
    const reason = (endingReasons[affiliation.id] || '').trim();
    if (action === 'dispute' && !reason) {
      setFormError('Enter a reason before disputing the ending request.');
      return;
    }
    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      await respondToHospitalAffiliationEnd(affiliation.id, action, reason);
      setNotice(action === 'confirm' ? 'The affiliation ending was confirmed.' : 'The ending request was sent to Platform Admin as a dispute.');
      const updated = await listAllMyAffiliations();
      setAffiliations(updated.results);
    } catch (requestError) {
      setFormError(getApiErrorMessage(requestError, 'Unable to respond to this affiliation ending.'));
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);

  useEffect(() => {
    if (!hospitalId) return undefined;
    const controller = new AbortController();
    listPublicHospitalDepartments(hospitalId, { signal: controller.signal })
      .then((items) => {
        if (!controller.signal.aborted) setDepartments(items);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setFormError(getApiErrorMessage(requestError, 'Unable to load hospital departments.'));
          setDepartments([]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setDepartmentsLoading(false);
      });
    return () => controller.abort();
  }, [hospitalId]);

  async function submitRequest(event) {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      await requestHospitalAffiliation({
        hospital: Number(hospitalId),
        department: departmentId ? Number(departmentId) : null,
        designation: designation.trim(),
      });
      setNotice('Your affiliation request was sent to the hospital for review.');
      setHospitalId('');
      setDepartmentId('');
      setDepartments([]);
      setDepartmentsLoading(false);
      setDesignation('');
      const updated = await listAllMyAffiliations();
      setAffiliations(updated.results);
    } catch (requestError) {
      setFormError(getApiErrorMessage(requestError, 'Unable to submit the affiliation request.'));
    } finally {
      setSaving(false);
    }
  }

  async function respondInvitation(invitation, action) {
    if (saving) return;
    if (action === 'accept' && !window.confirm(`Accept the invitation from ${invitation.hospital_name}? The hospital must approve the affiliation afterward.`)) {
      return;
    }
    const reason = action === 'reject'
      ? window.prompt('Enter a reason for rejecting this invitation:')
      : '';
    if (action === 'reject' && !reason?.trim()) return;
    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      const response = await respondToDoctorInvitation(invitation.id, action, reason || '');
      const statusMessage = action === 'accept'
        ? `You accepted the invitation from ${invitation.hospital_name}. The affiliation is pending hospital approval.`
        : `You rejected the invitation from ${invitation.hospital_name}.`;
      setNotice(response.email_notification_sent
        ? `${statusMessage} An email notification was delivered.`
        : `${statusMessage} The email notification could not be delivered.`);
    } catch (requestError) {
      setFormError(getApiErrorMessage(requestError, 'Unable to respond to this invitation.'));
      setSaving(false);
      return;
    }
    try {
      const [updatedAffiliations, updatedInvitations] = await Promise.all([
        listAllMyAffiliations(),
        listMyDoctorInvitations(),
      ]);
      setAffiliations(updatedAffiliations.results);
      setInvitations(updatedInvitations.results);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Your response was saved, but the latest invitation and affiliation status could not be loaded.'));
    } finally {
      setSaving(false);
    }
  }

  async function cancelRequest(affiliation) {
    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      await cancelHospitalAffiliation(affiliation.id);
      setNotice(`Your request to ${affiliation.hospital_name} was cancelled.`);
      const updated = await listAllMyAffiliations();
      setAffiliations(updated.results);
    } catch (requestError) {
      setFormError(getApiErrorMessage(requestError, 'Unable to cancel this affiliation request.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="doctor-portal-page">
      <PageHeader title="Hospital Affiliations" description="Request association with an approved hospital and track its review status." />
      {notice && <ManagementNotice variant="success">{notice}</ManagementNotice>}
      {formError && <ManagementNotice variant="error">{formError}</ManagementNotice>}
      {error && (
        <div className="doctor-portal-page__error">
          <ManagementNotice variant="error">{error}</ManagementNotice>
          <Button variant="secondary" onClick={reloadAffiliations}>Try again</Button>
        </div>
      )}
      <Card>
        <div className="doctor-portal-page__card-heading">
          <div><h2>Hospital invitations</h2><p>Accepting creates a pending affiliation request that the hospital must approve.</p></div>
          <Button variant="ghost" size="sm" onClick={reloadAffiliations} aria-label="Refresh invitations"><RotateCw size={15} />Refresh</Button>
        </div>
        {loading ? <HealthNavInlineLoader label="Loading invitations…" /> : invitations.length ? (
          <div className="doctor-portal-page__affiliation-list">
            {invitations.map((invitation) => (
              <article className="doctor-portal-page__affiliation-card" key={invitation.id}>
                <div className="doctor-portal-page__affiliation-heading">
                  <span className="doctor-portal-page__hospital-icon" aria-hidden="true"><Building2 size={18} /></span>
                  <div><h3>{invitation.hospital_name}</h3><span><MapPin size={13} aria-hidden="true" />{invitation.hospital_city || 'Location unavailable'}{invitation.hospital_state ? `, ${invitation.hospital_state}` : ''}</span></div>
                  <Badge variant={statusVariant(invitation.status)}>{statusNames[invitation.status] || invitation.status}</Badge>
                </div>
                <dl>
                  <div><dt>Department</dt><dd>{invitation.department_name || 'Not specified'}</dd></div>
                  <div><dt>Designation</dt><dd>{invitation.designation || 'Not specified'}</dd></div>
                  <div><dt>Received</dt><dd>{dateLabel(invitation.created_at)}</dd></div>
                  <div><dt>Expires</dt><dd>{dateLabel(invitation.expires_at)}</dd></div>
                </dl>
                {invitation.message && <ManagementNotice>{invitation.message}</ManagementNotice>}
                {invitation.status === 'pending' && (
                  <div className="doctor-portal-page__claim-action">
                    <Button size="sm" disabled={saving} onClick={() => respondInvitation(invitation, 'accept')}>Accept invitation</Button>
                    <Button variant="secondary" size="sm" disabled={saving} onClick={() => respondInvitation(invitation, 'reject')}>Reject</Button>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : <EmptyState icon={Building2} title="No hospital invitations" description="Invitations sent by approved hospitals will appear here." />}
      </Card>

      <Card>
        <div className="doctor-portal-page__card-heading">
          <div><h2>Request a hospital affiliation</h2><p>Only approved hospitals can receive affiliation requests. The hospital admin decides whether to approve or reject.</p></div>
        </div>
        {eligibleHospitals.length ? (
          <form className="doctor-portal-page__affiliation-form" onSubmit={submitRequest}>
            <div className="doctor-portal-page__field">
              <label className="ui-field__label" htmlFor="doctor-affiliation-hospital">Approved hospital</label>
              <select id="doctor-affiliation-hospital" className="management-select" value={hospitalId} onChange={(event) => {
                const nextHospitalId = event.target.value;
                setHospitalId(nextHospitalId);
                setDepartments([]);
                setDepartmentId('');
                setDepartmentsLoading(Boolean(nextHospitalId));
                setFormError('');
              }} required>
                <option value="">Select a hospital</option>
                {eligibleHospitals.map((hospital) => <option key={hospital.id} value={hospital.id}>{hospital.name} — {hospital.city}</option>)}
              </select>
            </div>
            <div className="doctor-portal-page__field">
              <label className="ui-field__label" htmlFor="doctor-affiliation-department">Department (optional)</label>
              <select id="doctor-affiliation-department" className="management-select" value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} disabled={!hospitalId || departmentsLoading}>
                <option value="">{departmentsLoading ? 'Loading departments…' : 'No department selected'}</option>
                {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
              </select>
            </div>
            <Input label="Designation (optional)" value={designation} onChange={(event) => setDesignation(event.target.value)} maxLength={150} placeholder="Consultant" />
            <div className="doctor-portal-page__affiliation-submit">
              <Button type="submit" isLoading={saving} disabled={!hospitalId}><Plus size={16} aria-hidden="true" />Send request</Button>
            </div>
          </form>
        ) : !loading && !error ? (
          <p className="doctor-portal-page__empty">
            {hospitals.length
              ? 'You already have a pending or approved affiliation with every hospital currently listed.'
              : 'No approved hospitals are currently available to request.'}
          </p>
        ) : null}
      </Card>

      <Card>
        <div className="doctor-portal-page__card-heading">
          <div><h2>Your requests</h2><p>Pending requests can be cancelled. Either party can request ending an approved affiliation; the other party can confirm or dispute.</p></div>
        <Button variant="ghost" size="sm" onClick={reloadAffiliations} aria-label="Refresh affiliations"><RotateCw size={15} />Refresh</Button>
        </div>
        {loading ? <HealthNavInlineLoader label="Loading affiliations…" /> : affiliations.length ? (
          <div className="doctor-portal-page__affiliation-list">
            {affiliations.map((affiliation) => (
              <article className="doctor-portal-page__affiliation-card" key={affiliation.id}>
                <div className="doctor-portal-page__affiliation-heading">
                  <span className="doctor-portal-page__hospital-icon" aria-hidden="true"><Building2 size={18} /></span>
                  <div><h3>{affiliation.hospital_name}</h3><span><MapPin size={13} aria-hidden="true" />{affiliation.city || 'Location unavailable'}</span></div>
                  <Badge variant={statusVariant(affiliation.status)}>{affiliationStatusLabel(affiliation)}</Badge>
                </div>
                <dl>
                  <div><dt>Department</dt><dd>{affiliation.department_name || 'Not specified'}</dd></div>
                  <div><dt>Designation</dt><dd>{affiliation.designation || 'Not specified'}</dd></div>
                  <div><dt>Requested</dt><dd>{dateLabel(affiliation.requested_at)}</dd></div>
                  {affiliation.reviewed_at && <div><dt>Reviewed</dt><dd>{dateLabel(affiliation.reviewed_at)}</dd></div>}
                </dl>
                {affiliation.status === 'rejected' && affiliation.rejection_reason && (
                  <ManagementNotice variant="error">Hospital response: {affiliation.rejection_reason}</ManagementNotice>
                )}
                {affiliation.status === 'pending' && (
                  <Button variant="secondary" size="sm" disabled={saving} onClick={() => cancelRequest(affiliation)}>
                    <X size={15} aria-hidden="true" />Cancel request
                  </Button>
                )}
                {affiliation.status === 'approved' && (
                  <div className="doctor-portal-page__claim-action">
                    <Input
                      label="Reason to end affiliation"
                      value={endingReasons[affiliation.id] || ''}
                      onChange={(event) => setEndingReasons((current) => ({ ...current, [affiliation.id]: event.target.value }))}
                    />
                    <Button variant="secondary" size="sm" disabled={saving} onClick={() => requestEnd(affiliation)}>
                      Request to end
                    </Button>
                  </div>
                )}
                {affiliation.status === 'ending_requested' && (
                  <>
                    <ManagementNotice>
                      Ending request: {affiliation.ending_reason || 'No reason recorded.'}
                      {affiliation.ending_requested_by_doctor ? ' Waiting for the hospital to respond.' : ' Your response is required.'}
                    </ManagementNotice>
                    {!affiliation.ending_requested_by_doctor && (
                      <div className="doctor-portal-page__claim-action">
                        <Input
                          label="Reason if disputing"
                          value={endingReasons[affiliation.id] || ''}
                          onChange={(event) => setEndingReasons((current) => ({ ...current, [affiliation.id]: event.target.value }))}
                        />
                        <Button size="sm" disabled={saving} onClick={() => respondToEnd(affiliation, 'confirm')}>Confirm ending</Button>
                        <Button variant="secondary" size="sm" disabled={saving} onClick={() => respondToEnd(affiliation, 'dispute')}>Dispute</Button>
                      </div>
                    )}
                  </>
                )}
                {affiliation.status === 'ending_disputed' && (
                  <ManagementNotice variant="warning">
                    Ending dispute sent to Platform Admin. {affiliation.ending_reason}
                  </ManagementNotice>
                )}
              </article>
            ))}
          </div>
        ) : !error ? (
          <EmptyState icon={Building2} title="No affiliation requests yet" description="Choose an approved hospital above to request an affiliation." />
        ) : null}
      </Card>
    </div>
  );
}
