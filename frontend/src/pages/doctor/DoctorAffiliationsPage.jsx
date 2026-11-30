import { useCallback, useEffect, useState } from 'react';
import { Building2, MapPin, Plus, RotateCw, X } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import PageHeader from '../../components/ui/PageHeader';
import { ManagementNotice } from '../../components/hospital-admin/ManagementPrimitives';
import { getApiErrorMessage } from '../../services/apiErrors';
import { listAllHospitals, listPublicHospitalDepartments } from '../../services/hospitalService';
import {
  cancelHospitalAffiliation,
  listAllMyAffiliations,
  requestHospitalAffiliation,
} from '../../services/doctorPortalService';
import './doctor-portal-pages.css';

const statusNames = {
  pending: 'Pending review',
  approved: 'Approved',
  rejected: 'Rejected',
  revoked: 'Cancelled',
};

function statusVariant(status) {
  return ({ pending: 'warning', approved: 'success', rejected: 'error', revoked: 'neutral' })[status] || 'neutral';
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
  const [retry, setRetry] = useState(0);
  const eligibleHospitals = hospitals.filter((hospital) => !affiliations.some(
    (affiliation) => affiliation.hospital_id === hospital.id
      && ['pending', 'approved'].includes(affiliation.status),
  ));

  const load = useCallback(async (signal) => {
    try {
      const [affiliationData, hospitalData] = await Promise.all([
        listAllMyAffiliations({ signal }),
        listAllHospitals({}, { signal }),
      ]);
      if (!signal.aborted) {
        setAffiliations(affiliationData.results);
        setHospitals(hospitalData.results);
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
          <div><h2>Your requests</h2><p>Pending requests can be cancelled. Approved, rejected, and cancelled records are shown for reference.</p></div>
        <Button variant="ghost" size="sm" onClick={reloadAffiliations} aria-label="Refresh affiliations"><RotateCw size={15} />Refresh</Button>
        </div>
        {loading ? <p role="status">Loading affiliations…</p> : affiliations.length ? (
          <div className="doctor-portal-page__affiliation-list">
            {affiliations.map((affiliation) => (
              <article className="doctor-portal-page__affiliation-card" key={affiliation.id}>
                <div className="doctor-portal-page__affiliation-heading">
                  <span className="doctor-portal-page__hospital-icon" aria-hidden="true"><Building2 size={18} /></span>
                  <div><h3>{affiliation.hospital_name}</h3><span><MapPin size={13} aria-hidden="true" />{affiliation.city || 'Location unavailable'}</span></div>
                  <Badge variant={statusVariant(affiliation.status)}>{statusNames[affiliation.status] || affiliation.status}</Badge>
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
