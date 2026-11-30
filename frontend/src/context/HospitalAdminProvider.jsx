import { useMemo, useState } from 'react';
import { HospitalAdminContext } from './HospitalAdminContext';

export default function HospitalAdminProvider({ children, memberships }) {
  const activeMemberships = useMemo(
    () => memberships.filter((membership) => membership.status === 'active'),
    [memberships],
  );
  const [selectedHospitalId, setSelectedHospitalId] = useState('');
  const selectedMembership = activeMemberships.find(
    (membership) => String(membership.hospital_id) === selectedHospitalId,
  ) || activeMemberships[0] || null;

  const value = useMemo(() => ({
    memberships: activeMemberships,
    hospital: selectedMembership,
    hospitalId: selectedMembership?.hospital_id ?? null,
    selectHospital: setSelectedHospitalId,
  }), [activeMemberships, selectedMembership]);

  return (
    <HospitalAdminContext.Provider value={value}>
      {children}
    </HospitalAdminContext.Provider>
  );
}
