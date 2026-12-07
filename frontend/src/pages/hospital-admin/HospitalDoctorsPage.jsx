import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Stethoscope } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavPageLoader } from '../../components/common/HealthNavLoading';
import HospitalDoctorListingsPanel from '../../components/hospital-admin/HospitalDoctorListingsPanel';
import useHospitalAdmin from '../../context/useHospitalAdmin';
import { getApiErrorMessage } from '../../services/apiErrors';
import { listAllHospitalDoctors } from '../../services/hospitalAdminService';
import {
  cancelHospitalDoctorInvitation,
  createHospitalDoctorInvitation,
  listAllHospitalDoctorInvitations,
  requestHospitalAffiliationEnd,
  respondToHospitalAffiliationEnd,
  searchHospitalDoctors,
} from '../../services/hospitalService';
import { ManagementNotice } from '../../components/hospital-admin/ManagementPrimitives';
import './hospital-doctors.css';
import './hospital-management.css';

const affiliationStatusLabels = {
  approved: 'Approved',
  ending_requested: 'Ending requested',
  ending_disputed: 'Ending disputed',
};

const affiliationStatusVariants = {
  approved: 'success',
  ending_requested: 'warning',
  ending_disputed: 'error',
};

export default function HospitalDoctorsPage() {
  const { hospitalId, hospital } = useHospitalAdmin();
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [endingReasons, setEndingReasons] = useState({});
  const [endingError, setEndingError] = useState('');
  const [endingNotice, setEndingNotice] = useState('');
  const [endingBusyId, setEndingBusyId] = useState(null);
  const [directorySearch, setDirectorySearch] = useState('');
  const [directoryDoctors, setDirectoryDoctors] = useState([]);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryError, setDirectoryError] = useState('');
  const [invitationActionError, setInvitationActionError] = useState('');
  const [invitations, setInvitations] = useState([]);
  const [invitationStatusFilter, setInvitationStatusFilter] = useState('');
  const [savingInvitation, setSavingInvitation] = useState(false);
  const [invitationNotice, setInvitationNotice] = useState('');

  const loadDoctors = useCallback(async (signal) => {
    if (hospital?.hospital_status !== 'approved') {
      setDoctors([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { results } = await listAllHospitalDoctors(hospitalId, { signal });
      if (!signal?.aborted) setDoctors(results);
    } catch (requestError) {
      if (!signal?.aborted) setError(getApiErrorMessage(requestError, 'Affiliated doctors could not be loaded.'));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [hospital?.hospital_status, hospitalId]);

  useEffect(() => {
    const controller = new AbortController();
    loadDoctors(controller.signal);
    return () => controller.abort();
  }, [loadDoctors]);

  const filteredDoctors = useMemo(() => doctors.filter((doctor) => (
    `${doctor.display_name} ${doctor.specialization} ${doctor.department_name || ''}`
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  )), [doctors, search]);

  const loadInvitationsAndSearch = useCallback(async (signal) => {
    if (!hospitalId) return;
    setDirectoryLoading(true);
    setDirectoryError('');
    setInvitationActionError('');
    try {
      const [directory, invitationData] = await Promise.all([
        searchHospitalDoctors(hospitalId, directorySearch, { signal }),
        listAllHospitalDoctorInvitations(
          hospitalId,
          { ...(invitationStatusFilter ? { status: invitationStatusFilter } : {}) },
          { signal },
        ),
      ]);
      if (!signal?.aborted) {
        setDirectoryDoctors(directory.results);
        setInvitations(invitationData.results);
      }
    } catch (requestError) {
      if (!signal?.aborted) setDirectoryError(getApiErrorMessage(requestError, 'Invitations could not be loaded.'));
    } finally {
      if (!signal?.aborted) setDirectoryLoading(false);
    }
  }, [hospitalId, directorySearch, invitationStatusFilter]);

  useEffect(() => {
    const controller = new AbortController();
    if (hospital?.hospital_status === 'approved') loadInvitationsAndSearch(controller.signal);
    return () => controller.abort();
  }, [hospital?.hospital_status, loadInvitationsAndSearch]);

  async function inviteDoctor(doctor) {
    if (savingInvitation) return;
    setSavingInvitation(true);
    setInvitationNotice('');
    setInvitationActionError('');
    try {
      const invitation = await createHospitalDoctorInvitation(hospitalId, {
        doctor: doctor.id,
        designation: '',
        message: '',
      });
      setInvitationNotice(invitation.email_notification_sent
        ? `Invitation sent to ${doctor.display_name}; an email notification was delivered.`
        : `Invitation created for ${doctor.display_name}, but email could not be delivered. They can still review it in their Doctor Portal.`);
      await loadInvitationsAndSearch();
    } catch (requestError) {
      setInvitationActionError(getApiErrorMessage(requestError, 'The invitation could not be sent.'));
    } finally {
      setSavingInvitation(false);
    }
  }

  async function cancelInvitation(invitation) {
    if (savingInvitation || !window.confirm(`Cancel the pending invitation for ${invitation.doctor_name}?`)) return;
    setSavingInvitation(true);
    setInvitationActionError('');
    setInvitationNotice('');
    try {
      const result = await cancelHospitalDoctorInvitation(hospitalId, invitation.id);
      setInvitationNotice(result.email_notification_sent
        ? `Invitation for ${invitation.doctor_name} was cancelled and the hospital email notification was delivered.`
        : `Invitation for ${invitation.doctor_name} was cancelled, but the email notification could not be delivered.`);
      await loadInvitationsAndSearch();
    } catch (requestError) {
      setInvitationActionError(getApiErrorMessage(requestError, 'The invitation could not be cancelled.'));
    } finally {
      setSavingInvitation(false);
    }
  }

  async function changeAffiliationEnd(doctor, action) {
    const reason = (endingReasons[doctor.affiliation_id] || '').trim();
    if (action !== 'confirm' && !reason) {
      setEndingError('Enter a reason before submitting this affiliation action.');
      return;
    }
    setEndingBusyId(doctor.affiliation_id);
    setEndingError('');
    setEndingNotice('');
    try {
      if (action === 'request') {
        await requestHospitalAffiliationEnd(hospitalId, doctor.affiliation_id, reason);
        setEndingNotice(`Ending request sent for ${doctor.display_name}.`);
      } else {
        await respondToHospitalAffiliationEnd(hospitalId, doctor.affiliation_id, action, reason);
        setEndingNotice(action === 'confirm' ? 'Affiliation ending confirmed.' : 'Affiliation ending disputed and sent to Platform Admin.');
      }
      await loadDoctors();
    } catch (requestError) {
      setEndingError(getApiErrorMessage(requestError, 'The affiliation action could not be completed.'));
    } finally {
      setEndingBusyId(null);
    }
  }

  return (
    <div className="hospital-management">
      <PageHeader
        title="Hospital Doctors"
        description="Manage hospital-specific doctor listings separately from HealthNav doctor-account affiliations."
        className="hospital-management__header"
      />
      {hospital?.hospital_status !== 'approved' && (
        <ManagementNotice>Doctor affiliations are visible after the hospital is approved.</ManagementNotice>
      )}
      {error && <ManagementNotice variant="error">{error}</ManagementNotice>}
      {endingNotice && <ManagementNotice variant="success">{endingNotice}</ManagementNotice>}
      {endingError && <ManagementNotice variant="error">{endingError}</ManagementNotice>}
      {error && <Button variant="secondary" size="sm" onClick={() => loadDoctors()}>Retry loading doctors</Button>}
      {directoryError && (
        <ManagementNotice variant="error">
          {directoryError}{' '}
          <Button variant="ghost" size="sm" onClick={() => loadInvitationsAndSearch()}>
            Retry loading directory and invitations
          </Button>
        </ManagementNotice>
      )}
      {invitationActionError && <ManagementNotice variant="error">{invitationActionError}</ManagementNotice>}
      {invitationNotice && <ManagementNotice variant="success">{invitationNotice}</ManagementNotice>}
      {hospital?.hospital_status === 'approved' && (
        <>
        <Card className="hospital-management__directory">
          <div className="hospital-management__directory-heading">
            <div><h2>Invite verified doctors</h2><p>Search professionally verified, active HealthNav doctors.</p></div>
          </div>
          <div className="hospital-management__filters">
            <Input
              label="Doctor search"
              value={directorySearch}
              onChange={(event) => setDirectorySearch(event.target.value)}
              placeholder="Name, specialty, qualification, or registration number"
              icon={Search}
            />
          </div>
          {directoryLoading ? (
            <HealthNavPageLoader label="Searching verified doctors" rows={2} />
          ) : directoryError ? (
            <EmptyState
              icon={Stethoscope}
              title="Doctor directory unavailable"
              description="The doctor directory could not be loaded."
            />
          ) : directoryDoctors.length ? (
            <div className="hospital-management__facility-grid">
              {directoryDoctors.map((doctor) => (
                <article className="management-item-card" key={doctor.id}>
                  <div className="management-item-card__title-row">
                    <h3>{doctor.display_name}</h3>
                    <Badge variant="success">Verified</Badge>
                  </div>
                  <p className="management-item-card__description">{doctor.specialization}</p>
                  <p className="management-item-card__description">{doctor.qualifications}</p>
                  <p className="management-item-card__description">{doctor.experience_years} years of experience</p>
                  <a href={`/doctors/${doctor.id}`}>View public profile</a>
                  <Button size="sm" disabled={savingInvitation} onClick={() => inviteDoctor(doctor)}>Send invitation</Button>
                </article>
              ))}
            </div>
          ) : <EmptyState icon={Stethoscope} title="No verified doctors found" description="Try a broader name, specialty, qualification, or registration search." />}
          <div className="hospital-management__directory-heading" style={{ marginTop: 'var(--space-5)' }}>
            <div><h2>Sent invitations</h2><p>Track pending, accepted, rejected, expired, and cancelled invitations.</p></div>
            <label className="management-filter">
              <span className="ui-field__label">Invitation status</span>
              <select className="management-select" value={invitationStatusFilter} onChange={(event) => setInvitationStatusFilter(event.target.value)}>
                <option value="">All statuses</option>
                <option value="pending">Pending</option>
                <option value="accepted">Accepted</option>
                <option value="rejected">Rejected</option>
                <option value="expired">Expired</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
          </div>
          {!directoryLoading && directoryError && (
            <EmptyState
              icon={Stethoscope}
              title="Invitations unavailable"
              description="The invitation list could not be loaded."
            />
          )}
          {!directoryLoading && !directoryError && !invitations.length && <EmptyState icon={Stethoscope} title="No invitations to show" description="Invitations matching this status will appear here." />}
          {invitations.map((invitation) => (
            <article className="management-item-card" key={invitation.id} style={{ marginBottom: 'var(--space-2)' }}>
              <div className="management-item-card__title-row">
                <h3>{invitation.doctor_name}</h3>
                <Badge variant={invitation.status === 'pending' ? 'warning' : invitation.status === 'accepted' ? 'success' : invitation.status === 'rejected' ? 'error' : 'neutral'}>
                  {invitation.status[0].toUpperCase() + invitation.status.slice(1)}
                </Badge>
              </div>
              <p>{invitation.specialization} · {invitation.department_name || 'No department selected'}</p>
              {invitation.status === 'accepted' && <p>The doctor accepted; affiliation approval is still pending.</p>}
              {invitation.status === 'pending' && (
                <Button variant="secondary" size="sm" disabled={savingInvitation} onClick={() => cancelInvitation(invitation)}>Cancel invitation</Button>
              )}
            </article>
          ))}
        </Card>
        <HospitalDoctorListingsPanel />
        <Card className="hospital-management__directory">
          <div className="hospital-management__directory-heading">
            <div>
              <h2>Hospital doctors</h2>
              <p>{doctors.length} active HealthNav account affiliation{doctors.length === 1 ? '' : 's'}</p>
            </div>
          </div>
          <div className="hospital-management__filters">
            <Input
              label="Search doctors"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, specialty, or department"
              icon={Search}
            />
          </div>
          {loading ? (
            <HealthNavPageLoader label="Loading affiliated doctors" rows={3} />
          ) : error && !doctors.length ? (
            <p role="status">Doctors could not be displayed because the hospital API request failed.</p>
          ) : filteredDoctors.length ? (
            <div className="hospital-management__facility-grid">
              {filteredDoctors.map((doctor) => (
                <article className="management-item-card" key={doctor.id}>
                  <div className="management-item-card__title-row">
                    <h3>{doctor.display_name}</h3>
                    <Badge variant={affiliationStatusVariants[doctor.affiliation_status] || 'neutral'}>
                      {affiliationStatusLabels[doctor.affiliation_status] || doctor.affiliation_status}
                    </Badge>
                  </div>
                  <p className="management-item-card__description">{doctor.specialization}</p>
                  <div className="management-item-card__details">
                    <p><strong>Qualifications:</strong> {doctor.qualifications}</p>
                    <p><strong>Department:</strong> {doctor.department_name || 'Not assigned'}</p>
                    <p><strong>Designation:</strong> {doctor.designation || 'Not specified'}</p>
                    <p><strong>Experience:</strong> {doctor.experience_years} years</p>
                    {doctor.consultation_fee != null && (
                      <p><strong>Consultation fee:</strong> {doctor.currency} {doctor.consultation_fee}</p>
                    )}
                  </div>
                  {doctor.affiliation_status === 'approved' && (
                    <div className="hospital-doctor-listings__claim-actions">
                      <Input
                        label="Reason to end affiliation"
                        value={endingReasons[doctor.affiliation_id] || ''}
                        onChange={(event) => setEndingReasons((current) => ({ ...current, [doctor.affiliation_id]: event.target.value }))}
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={endingBusyId === doctor.affiliation_id}
                        onClick={() => changeAffiliationEnd(doctor, 'request')}
                      >
                        Request to end affiliation
                      </Button>
                    </div>
                  )}
                  {doctor.affiliation_status === 'ending_requested' && (
                    <>
                      <ManagementNotice>
                        Ending request: {doctor.ending_reason || 'No reason recorded.'}
                        {doctor.ending_requested_by_doctor ? ' The doctor requested this; hospital response is needed.' : ' Waiting for the doctor to respond.'}
                      </ManagementNotice>
                      {doctor.ending_requested_by_doctor && (
                        <div className="hospital-doctor-listings__claim-actions">
                          <Input
                            label="Reason if disputing"
                            value={endingReasons[doctor.affiliation_id] || ''}
                            onChange={(event) => setEndingReasons((current) => ({ ...current, [doctor.affiliation_id]: event.target.value }))}
                          />
                          <Button size="sm" disabled={endingBusyId === doctor.affiliation_id} onClick={() => changeAffiliationEnd(doctor, 'confirm')}>Confirm ending</Button>
                          <Button variant="secondary" size="sm" disabled={endingBusyId === doctor.affiliation_id} onClick={() => changeAffiliationEnd(doctor, 'dispute')}>Dispute</Button>
                        </div>
                      )}
                    </>
                  )}
                  {doctor.affiliation_status === 'ending_disputed' && (
                    <ManagementNotice variant="warning">Affiliation ending is under Platform Admin review.</ManagementNotice>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Stethoscope}
              title={doctors.length ? 'No matching doctors' : 'No approved affiliated doctors'}
              description={doctors.length ? 'Try another search.' : 'This existing roster shows affiliated HealthNav doctor accounts. Hospital-managed listings are managed above.'}
            />
          )}
        </Card>
        </>
      )}
    </div>
  );
}
