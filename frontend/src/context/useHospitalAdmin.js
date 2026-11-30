import { useContext } from 'react';
import { HospitalAdminContext } from './HospitalAdminContext';

export default function useHospitalAdmin() {
  const context = useContext(HospitalAdminContext);
  if (!context) {
    throw new Error('Hospital Admin pages must be rendered inside HospitalAdminProvider.');
  }
  return context;
}
