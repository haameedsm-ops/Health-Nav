import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Stethoscope } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import PageHeader from '../../components/ui/PageHeader';
import useHospitalAdmin from '../../context/useHospitalAdmin';
import { getApiErrorMessage } from '../../services/apiErrors';
import { listAllHospitalDoctors } from '../../services/hospitalAdminService';
import { ManagementNotice } from '../../components/hospital-admin/ManagementPrimitives';
import './hospital-doctors.css';
import './hospital-management.css';

export default function HospitalDoctorsPage() {
  const { hospitalId, hospital } = useHospitalAdmin();
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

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

  return (
    <div className="hospital-management">
      <PageHeader
        title="Affiliated Doctors"
        description="Approved doctors whose verified profiles are visible for this hospital."
        className="hospital-management__header"
      />
      {hospital?.hospital_status !== 'approved' && (
        <ManagementNotice>Doctor affiliations are visible after the hospital is approved.</ManagementNotice>
      )}
      {error && <ManagementNotice variant="error">{error}</ManagementNotice>}
      {hospital?.hospital_status === 'approved' && (
        <Card className="hospital-management__directory">
          <div className="hospital-management__directory-heading">
            <div>
              <h2>Hospital doctors</h2>
              <p>{doctors.length} verified, approved affiliation{doctors.length === 1 ? '' : 's'}</p>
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
            <p role="status">Loading affiliated doctors…</p>
          ) : error && !doctors.length ? (
            <p role="status">Doctors could not be displayed because the hospital API request failed.</p>
          ) : filteredDoctors.length ? (
            <div className="hospital-management__facility-grid">
              {filteredDoctors.map((doctor) => (
                <article className="management-item-card" key={doctor.id}>
                  <div className="management-item-card__title-row">
                    <h3>{doctor.display_name}</h3>
                    <Badge variant="success">Approved</Badge>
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
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Stethoscope}
              title={doctors.length ? 'No matching doctors' : 'No approved affiliated doctors'}
              description={doctors.length ? 'Try another search.' : 'Doctors appear here only after their profile and hospital affiliation are approved.'}
            />
          )}
        </Card>
      )}
    </div>
  );
}
