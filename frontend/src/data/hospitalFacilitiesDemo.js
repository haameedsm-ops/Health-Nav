import { isValidDemoRecord, readDemoRecords, saveDemoRecords } from './hospitalAdminDemoStorage';

export const HOSPITAL_FACILITIES_STORAGE_KEY = 'healthnav.hospitalFacilities.demo.v1';
export const HOSPITAL_FACILITIES_UPDATED_EVENT = 'healthnav:hospital-facilities-updated';

export const facilityCategories = [
  'Emergency',
  'Patient Care',
  'Diagnostics',
  'Infrastructure',
  'Accessibility',
  'Other',
];

export const hospitalFacilitiesDemo = [
  { id: 'admin-demo-fac-emergency', name: '24/7 Emergency', category: 'Emergency', description: 'Round-the-clock emergency assessment and stabilization.', available: true, operatingHours: 'Open 24 hours', location: 'Ground floor, Block A', icon: 'ambulance' },
  { id: 'admin-demo-fac-icu', name: 'Intensive Care Unit', category: 'Patient Care', description: 'Monitored critical care beds supported by trained clinical teams.', available: true, operatingHours: 'Open 24 hours', location: 'Block B, Level 2', icon: 'heart-pulse' },
  { id: 'admin-demo-fac-ot', name: 'Operation Theatre', category: 'Patient Care', description: 'Equipped surgical suites for scheduled procedures.', available: true, operatingHours: 'By scheduled procedure', location: 'Block B, Level 3', icon: 'activity' },
  { id: 'admin-demo-fac-pharmacy', name: 'Pharmacy', category: 'Patient Care', description: 'On-site pharmacy counter for common prescriptions and supplies.', available: true, operatingHours: '07:00–22:00', location: 'Main lobby', icon: 'pill' },
  { id: 'admin-demo-fac-ambulance', name: 'Ambulance Service', category: 'Emergency', description: 'Hospital-coordinated transport for emergency patients.', available: true, operatingHours: 'Open 24 hours', location: 'Emergency entrance', icon: 'ambulance' },
  { id: 'admin-demo-fac-blood-bank', name: 'Blood Bank', category: 'Patient Care', description: 'Fictional demo blood storage and transfusion support facility.', available: false, operatingHours: '08:00–20:00', location: 'Block A, Level 1', icon: 'droplet' },
  { id: 'admin-demo-fac-mri', name: 'MRI Suite', category: 'Diagnostics', description: 'Magnetic resonance imaging appointments by referral.', available: true, operatingHours: '08:00–20:00', location: 'Diagnostics wing', icon: 'scan' },
  { id: 'admin-demo-fac-ct', name: 'CT Scan', category: 'Diagnostics', description: 'Computed tomography imaging for scheduled diagnostic studies.', available: true, operatingHours: '08:00–20:00', location: 'Diagnostics wing', icon: 'scan' },
  { id: 'admin-demo-fac-xray', name: 'X-Ray', category: 'Diagnostics', description: 'Digital radiography services for outpatient and inpatient care.', available: true, operatingHours: '07:00–21:00', location: 'Diagnostics wing', icon: 'scan' },
  { id: 'admin-demo-fac-lab', name: 'Clinical Laboratory', category: 'Diagnostics', description: 'Routine sample collection and laboratory processing.', available: true, operatingHours: '06:00–20:00', location: 'Block A, Level 1', icon: 'flask' },
  { id: 'admin-demo-fac-parking', name: 'Visitor Parking', category: 'Infrastructure', description: 'Designated visitor parking area with limited demo capacity.', available: false, operatingHours: '06:00–22:00', location: 'East campus entrance', icon: 'parking' },
  { id: 'admin-demo-fac-wheelchair', name: 'Wheelchair Access', category: 'Accessibility', description: 'Step-free access at the main entrance and public service areas.', available: true, operatingHours: 'Open 24 hours', location: 'Main entrance', icon: 'accessibility' },
  { id: 'admin-demo-fac-cafeteria', name: 'Cafeteria', category: 'Other', description: 'Small visitor cafeteria offering refreshments and meals.', available: true, operatingHours: '07:00–19:00', location: 'Garden level', icon: 'coffee' },
  { id: 'admin-demo-fac-lounge', name: 'Waiting Lounge', category: 'Other', description: 'Seating area for patients and visitors near outpatient clinics.', available: true, operatingHours: '06:00–22:00', location: 'Outpatient block', icon: 'armchair' },
];

function isValidFacility(record) {
  return (
    isValidDemoRecord(record) &&
    typeof record.category === 'string' &&
    typeof record.description === 'string' &&
    typeof record.available === 'boolean' &&
    typeof record.operatingHours === 'string' &&
    typeof record.location === 'string' &&
    typeof record.icon === 'string'
  );
}

export function readHospitalFacilities() {
  return readDemoRecords(
    HOSPITAL_FACILITIES_STORAGE_KEY,
    hospitalFacilitiesDemo,
    isValidFacility,
  );
}

export function saveHospitalFacilities(facilities) {
  saveDemoRecords(
    HOSPITAL_FACILITIES_STORAGE_KEY,
    HOSPITAL_FACILITIES_UPDATED_EVENT,
    facilities,
  );
}
