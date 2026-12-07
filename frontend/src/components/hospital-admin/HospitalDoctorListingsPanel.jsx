import { useCallback, useEffect, useState } from 'react';
import { Check, Edit3, Plus, RotateCcw, UserRound, X } from 'lucide-react';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import Card from '../ui/Card';
import Input from '../ui/Input';
import { HealthNavPageLoader } from '../common/HealthNavLoading';
import { ManagementNotice } from './ManagementPrimitives';
import useHospitalAdmin from '../../context/useHospitalAdmin';
import { getApiErrorMessage } from '../../services/apiErrors';
import { listPublicHospitalDepartments } from '../../services/hospitalService';
import {
  createHospitalDoctorListing,
  decideHospitalDoctorListingClaim,
  listAllHospitalDoctorListingClaims,
  listAllHospitalDoctorListings,
  updateHospitalDoctorListing,
} from '../../services/hospitalAdminService';

const blankListing = {
  display_name: '',
  qualifications: '',
  specialization: '',
  experience_years: '0',
  department: '',
  designation: '',
  consultation_fee: '',
  currency: 'INR',
  languages: '',
  schedule: '[]',
};

function getScheduleText(schedule) {
  return JSON.stringify(schedule || [], null, 2);
}

export default function HospitalDoctorListingsPanel() {
  const { hospitalId, hospital } = useHospitalAdmin();
  const [listings, setListings] = useState([]);
  const [claims, setClaims] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState(blankListing);
  const [editingId, setEditingId] = useState(null);
  const [rejectReasons, setRejectReasons] = useState({});
  const [deactivationReasons, setDeactivationReasons] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);

  const load = useCallback(async (signal) => {
    try {
      const [listingResult, claimResult, departmentResult] = await Promise.all([
        listAllHospitalDoctorListings(hospitalId, { signal }),
        listAllHospitalDoctorListingClaims(hospitalId, { signal }),
        listPublicHospitalDepartments(hospitalId, { signal }),
      ]);
      if (!signal.aborted) {
        setListings(listingResult.results);
        setClaims(claimResult.results);
        setDepartments(departmentResult);
        setError('');
      }
    } catch (requestError) {
      if (!signal.aborted) setError(getApiErrorMessage(requestError, 'Hospital doctor listings could not be loaded.'));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [hospitalId]);

  useEffect(() => {
    if (!hospitalId || hospital?.hospital_status !== 'approved') {
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [hospital?.hospital_status, hospitalId, load, retry]);

  function editListing(listing) {
    setEditingId(listing.id);
    setForm({
      display_name: listing.display_name,
      qualifications: listing.qualifications || '',
      specialization: listing.specialization || '',
      experience_years: String(listing.experience_years ?? 0),
      department: listing.department || '',
      designation: listing.designation || '',
      consultation_fee: listing.consultation_fee ?? '',
      currency: listing.currency || 'INR',
      languages: (listing.languages || []).join(', '),
      schedule: getScheduleText(listing.schedule),
      is_active: listing.is_active,
    });
    setError('');
    setNotice('');
  }

  function clearForm() {
    setEditingId(null);
    setForm(blankListing);
  }

  async function saveListing(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    let schedule;
    try {
      schedule = JSON.parse(form.schedule);
    } catch {
      setError('Schedule must be valid JSON using weekday, start, and end fields.');
      setSaving(false);
      return;
    }
    const payload = {
      display_name: form.display_name.trim(),
      qualifications: form.qualifications.trim(),
      specialization: form.specialization.trim(),
      experience_years: Number(form.experience_years),
      department: form.department ? Number(form.department) : null,
      designation: form.designation.trim(),
      consultation_fee: form.consultation_fee === '' ? null : form.consultation_fee,
      currency: form.currency.trim().toUpperCase(),
      languages: form.languages.split(',').map((language) => language.trim()).filter(Boolean),
      schedule,
    };
    try {
      if (editingId) {
        await updateHospitalDoctorListing(hospitalId, editingId, payload);
        setNotice('Hospital doctor listing updated.');
      } else {
        await createHospitalDoctorListing(hospitalId, payload);
        setNotice('Hospital doctor listing created.');
      }
      clearForm();
      setRetry((current) => current + 1);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The hospital doctor listing could not be saved.'));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(listing) {
    const reason = (deactivationReasons[listing.id] || '').trim();
    if (listing.is_active && !reason) {
      setError('Enter a reason before deactivating this listing.');
      return;
    }
    setBusyId(listing.id);
    setError('');
    setNotice('');
    try {
      await updateHospitalDoctorListing(hospitalId, listing.id, {
        is_active: !listing.is_active,
        reason,
      });
      setNotice(listing.is_active ? 'Listing deactivated.' : 'Listing restored.');
      setRetry((current) => current + 1);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The listing status could not be changed.'));
    } finally {
      setBusyId(null);
    }
  }

  async function reviewClaim(claim, decision) {
    const reason = (rejectReasons[claim.id] || '').trim();
    if (decision === 'reject' && !reason) {
      setError('Enter a reason before rejecting a listing claim.');
      return;
    }
    setBusyId(claim.id);
    setError('');
    setNotice('');
    try {
      await decideHospitalDoctorListingClaim(hospitalId, claim.id, decision, reason);
      setNotice(`Claim ${decision === 'approve' ? 'approved and linked' : 'rejected'}. Hospital listing details were not overwritten.`);
      setRetry((current) => current + 1);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The claim decision could not be saved.'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="hospital-doctor-listings">
      {notice && <ManagementNotice variant="success">{notice}</ManagementNotice>}
      {error && <ManagementNotice variant="error">{error}</ManagementNotice>}

      <Card>
        <div className="hospital-doctor-listings__heading">
          <div>
            <h2>{editingId ? 'Edit hospital doctor listing' : 'Add hospital-managed doctor'}</h2>
            <p>Create a directory entry even when the doctor does not have a HealthNav account.</p>
          </div>
          {editingId && <Button variant="secondary" onClick={clearForm}>Cancel edit</Button>}
        </div>
        <form className="hospital-doctor-listings__form" onSubmit={saveListing}>
          <Input
            label="Doctor name"
            value={form.display_name}
            onChange={(event) => setForm((current) => ({ ...current, display_name: event.target.value }))}
            required
            maxLength={200}
          />
          <Input
            label="Specialization"
            value={form.specialization}
            onChange={(event) => setForm((current) => ({ ...current, specialization: event.target.value }))}
            maxLength={150}
          />
          <Input
            label="Qualifications"
            value={form.qualifications}
            onChange={(event) => setForm((current) => ({ ...current, qualifications: event.target.value }))}
            maxLength={500}
          />
          <Input
            label="Experience (years)"
            type="number"
            min="0"
            max="100"
            value={form.experience_years}
            onChange={(event) => setForm((current) => ({ ...current, experience_years: event.target.value }))}
          />
          <label className="hospital-doctor-listings__field">
            <span className="ui-field__label">Department</span>
            <select
              className="management-select"
              value={form.department}
              onChange={(event) => setForm((current) => ({ ...current, department: event.target.value }))}
            >
              <option value="">Not assigned</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>{department.name}</option>
              ))}
            </select>
          </label>
          <Input
            label="Designation"
            value={form.designation}
            onChange={(event) => setForm((current) => ({ ...current, designation: event.target.value }))}
            maxLength={150}
          />
          <Input
            label="Hospital consultation fee"
            type="number"
            min="0"
            step="0.01"
            value={form.consultation_fee}
            onChange={(event) => setForm((current) => ({ ...current, consultation_fee: event.target.value }))}
          />
          <Input
            label="Currency (ISO code)"
            value={form.currency}
            onChange={(event) => setForm((current) => ({ ...current, currency: event.target.value }))}
            maxLength={3}
          />
          <Input
            label="Languages (comma-separated)"
            value={form.languages}
            onChange={(event) => setForm((current) => ({ ...current, languages: event.target.value }))}
            placeholder="English, Hindi"
          />
          <label className="hospital-doctor-listings__field hospital-doctor-listings__field--wide">
            <span className="ui-field__label">Weekly schedule (JSON)</span>
            <textarea
              className="management-form__textarea"
              rows="4"
              value={form.schedule}
              onChange={(event) => setForm((current) => ({ ...current, schedule: event.target.value }))}
              placeholder={'[{"day":"monday","start":"09:00","end":"17:00"}]'}
            />
            <span className="hospital-doctor-listings__hint">Use weekday slots with 24-hour HH:MM start/end times; overlapping slots are rejected.</span>
          </label>
          <div className="hospital-doctor-listings__form-actions">
            <Button type="submit" isLoading={saving} disabled={saving}>
              {editingId ? <Edit3 size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
              {editingId ? 'Save listing' : 'Create listing'}
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <div className="hospital-doctor-listings__heading">
          <div><h2>Managed listings</h2><p>{listings.length} listing{listings.length === 1 ? '' : 's'} including inactive entries.</p></div>
        </div>
        {loading ? <HealthNavPageLoader label="Loading hospital doctor listings" rows={3} /> : listings.length ? (
          <div className="hospital-doctor-listings__list">
            {listings.map((listing) => (
              <article className="hospital-doctor-listings__item" key={listing.id}>
                <div>
                  <h3>{listing.display_name}</h3>
                  <p>{listing.specialization || 'Specialization not listed'} · {listing.department_name || 'No department'}</p>
                  <div className="hospital-doctor-listings__badges">
                    <Badge variant={listing.is_active ? 'success' : 'neutral'}>{listing.is_active ? 'Active' : 'Inactive'}</Badge>
                    {listing.is_claimed && <Badge variant={listing.credential_verified ? 'success' : 'warning'}>{listing.credential_verified ? 'Verified doctor linked' : 'Doctor account linked'}</Badge>}
                  </div>
                </div>
                <div className="hospital-doctor-listings__item-actions">
                  <Button variant="secondary" size="sm" onClick={() => editListing(listing)}><Edit3 size={14} /> Edit</Button>
                  {listing.is_active && (
                    <Input
                      label="Deactivation reason"
                      value={deactivationReasons[listing.id] || ''}
                      onChange={(event) => setDeactivationReasons((current) => ({
                        ...current,
                        [listing.id]: event.target.value,
                      }))}
                    />
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busyId === listing.id}
                    onClick={() => toggleActive(listing)}
                  >
                    {listing.is_active ? <X size={14} /> : <RotateCcw size={14} />}
                    {listing.is_active ? 'Deactivate' : 'Restore'}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ) : <p>No hospital-managed doctor listings yet.</p>}
      </Card>

      <Card>
        <div className="hospital-doctor-listings__heading">
          <div><h2>Doctor listing claims</h2><p>Approving links the doctor's account without replacing hospital-managed details.</p></div>
          <Badge variant="warning">{claims.filter((claim) => claim.status === 'pending').length} pending</Badge>
        </div>
        {claims.length ? (
          <div className="hospital-doctor-listings__list">
            {claims.map((claim) => (
              <article className="hospital-doctor-listings__item" key={claim.id}>
                <div className="hospital-doctor-listings__claim">
                  <h3><UserRound size={15} aria-hidden="true" /> {claim.doctor_name} claims {claim.listing_name}</h3>
                  <p>{claim.specialization || 'Specialization not provided'} · {claim.qualifications || 'Qualifications not provided'}</p>
                  <Badge variant={claim.status === 'pending' ? 'warning' : claim.status === 'approved' ? 'success' : 'neutral'}>{claim.status}</Badge>
                  {claim.claim_reason && <p>Doctor's explanation: {claim.claim_reason}</p>}
                  {claim.status === 'pending' && (
                    <div className="hospital-doctor-listings__claim-actions">
                      <Input
                        label="Rejection reason (required to reject)"
                        value={rejectReasons[claim.id] || ''}
                        onChange={(event) => setRejectReasons((current) => ({ ...current, [claim.id]: event.target.value }))}
                      />
                      <Button disabled={busyId === claim.id} isLoading={busyId === claim.id} onClick={() => reviewClaim(claim, 'approve')}>
                        <Check size={15} /> Approve claim
                      </Button>
                      <Button variant="secondary" disabled={busyId === claim.id} onClick={() => reviewClaim(claim, 'reject')}>
                        <X size={15} /> Reject claim
                      </Button>
                    </div>
                  )}
                  {claim.status === 'disputed' && <p>A disputed claim is awaiting Platform Admin resolution.</p>}
                </div>
              </article>
            ))}
          </div>
        ) : <p>No doctor listing claims have been received.</p>}
      </Card>
    </div>
  );
}
