import { createDemoId, readDemoRecords, saveDemoRecords } from './hospitalAdminDemoStorage';

export const PLATFORM_HOSPITALS_STORAGE_KEY = 'healthnav.platformHospitals.demo.v1';
export const PLATFORM_HOSPITALS_UPDATED_EVENT = 'healthnav:platform-hospitals-updated';

export const platformHospitalStatuses = ['pending', 'approved', 'rejected', 'suspended'];
export const platformHospitalTypes = ['Community', 'Government', 'Multispeciality', 'Private', 'Specialty', 'Teaching'];

export const platformHospitalsDemo = [
  {
    id: 'platform-demo-aurora',
    name: 'Aurora Multispeciality Hospital',
    registrationId: 'HN-REG-2026-0042',
    type: 'Multispeciality',
    address: '12 Health Avenue, Central District',
    city: 'New Delhi',
    state: 'Delhi',
    pincode: '110001',
    email: 'hello@aurora-demo.example',
    phone: '+91 00000 00001',
    website: 'https://aurora-demo.example',
    administratorName: 'Dr. Kavita Sen',
    administratorDesignation: 'Hospital Administrator',
    administratorEmail: 'kavita.sen@aurora-demo.example',
    administratorPhone: '+91 00000 10001',
    registrationNumber: 'DHL-MCI-2010-042',
    registrationType: 'State Health Establishment',
    establishedYear: 2010,
    description: 'A fictional teaching hospital focused on coordinated, patient-first care.',
    departments: ['Cardiology', 'Neurology', 'General Medicine', 'Orthopedics'],
    facilities: ['Emergency Care', 'ICU', 'Diagnostic Imaging', 'Pharmacy'],
    doctorCount: 42,
    submittedAt: '2026-11-24T08:30:00.000Z',
    status: 'pending',
    rejectionReason: '',
    statusHistory: [{ status: 'pending', date: '2026-11-24T08:30:00.000Z', detail: 'Hospital application submitted.' }],
    active: false,
  },
  {
    id: 'platform-demo-sahyadri',
    name: 'Sahyadri Heart & Wellness Centre',
    registrationId: 'HN-REG-2026-0038',
    type: 'Specialty',
    address: '8 Seaside Road, Harbour Quarter',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400001',
    email: 'care@sahyadri-demo.example',
    phone: '+91 00000 00002',
    website: 'https://sahyadri-demo.example',
    administratorName: 'Dr. Mihir Kulkarni',
    administratorDesignation: 'Medical Director',
    administratorEmail: 'mihir.kulkarni@sahyadri-demo.example',
    administratorPhone: '+91 00000 10002',
    registrationNumber: 'MH-HE-2014-209',
    registrationType: 'State Health Establishment',
    establishedYear: 2014,
    description: 'A fictional cardiac centre with preventive care and round-the-clock support.',
    departments: ['Cardiology', 'General Medicine'],
    facilities: ['Emergency Care', 'ICU', 'Pharmacy', '24/7 Ambulance'],
    doctorCount: 25,
    submittedAt: '2026-11-22T11:15:00.000Z',
    status: 'pending',
    rejectionReason: '',
    statusHistory: [{ status: 'pending', date: '2026-11-22T11:15:00.000Z', detail: 'Hospital application submitted.' }],
    active: false,
  },
  {
    id: 'platform-demo-lotus',
    name: 'Lotus Children’s Hospital',
    registrationId: 'HN-REG-2026-0027',
    type: 'Specialty',
    address: '24 Garden Lane, East Bengaluru',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560038',
    email: 'hello@lotus-demo.example',
    phone: '+91 00000 00003',
    website: 'https://lotus-demo.example',
    administratorName: 'Dr. Nandita Rao',
    administratorDesignation: 'Hospital Administrator',
    administratorEmail: 'nandita.rao@lotus-demo.example',
    administratorPhone: '+91 00000 10003',
    registrationNumber: 'KA-CL-2017-118',
    registrationType: 'Clinical Establishment Registration',
    establishedYear: 2017,
    description: 'A fictional children’s hospital offering family-centred paediatric services.',
    departments: ['Pediatrics', 'Dermatology', 'General Medicine'],
    facilities: ['Emergency Care', 'NICU', 'Diagnostic Imaging', 'Pharmacy'],
    doctorCount: 18,
    submittedAt: '2026-11-19T07:40:00.000Z',
    status: 'approved',
    rejectionReason: '',
    statusHistory: [
      { status: 'pending', date: '2026-11-19T07:40:00.000Z', detail: 'Hospital application submitted.' },
      { status: 'approved', date: '2026-11-21T10:15:00.000Z', detail: 'Registration documents reviewed and approved.' },
    ],
    active: true,
  },
  {
    id: 'platform-demo-riverbend',
    name: 'Riverbend Orthopaedic Institute',
    registrationId: 'HN-REG-2026-0021',
    type: 'Specialty',
    address: '5 River View Road, West Hyderabad',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500001',
    email: 'care@riverbend-demo.example',
    phone: '+91 00000 00004',
    website: 'https://riverbend-demo.example',
    administratorName: 'Dr. Arvind Reddy',
    administratorDesignation: 'Managing Trustee',
    administratorEmail: 'arvind.reddy@riverbend-demo.example',
    administratorPhone: '+91 00000 10004',
    registrationNumber: 'TS-HE-2012-077',
    registrationType: 'State Health Establishment',
    establishedYear: 2012,
    description: 'A fictional orthopaedic institute for mobility, rehabilitation and recovery.',
    departments: ['Orthopedics', 'Neurology', 'General Medicine'],
    facilities: ['Emergency Care', 'Physiotherapy', 'Diagnostic Imaging', 'ICU'],
    doctorCount: 21,
    submittedAt: '2026-11-16T13:00:00.000Z',
    status: 'approved',
    rejectionReason: '',
    statusHistory: [
      { status: 'pending', date: '2026-11-16T13:00:00.000Z', detail: 'Hospital application submitted.' },
      { status: 'approved', date: '2026-11-18T09:30:00.000Z', detail: 'Hospital registration approved.' },
    ],
    active: true,
  },
  {
    id: 'platform-demo-cedar',
    name: 'Cedar Grove Community Hospital',
    registrationId: 'HN-REG-2026-0016',
    type: 'Community',
    address: '17 Cedar Street, Green Park',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411001',
    email: 'hello@cedar-demo.example',
    phone: '+91 00000 00005',
    website: '',
    administratorName: 'Ms. Ritu Bhandari',
    administratorDesignation: 'Chief Administrator',
    administratorEmail: 'ritu.bhandari@cedar-demo.example',
    administratorPhone: '+91 00000 10005',
    registrationNumber: 'MH-CE-2018-332',
    registrationType: 'Clinical Establishment Registration',
    establishedYear: 2018,
    description: 'A fictional community hospital with accessible everyday health services.',
    departments: ['General Medicine', 'Pediatrics', 'Dermatology'],
    facilities: ['Pharmacy', 'Diagnostic Imaging', '24/7 Ambulance'],
    doctorCount: 0,
    submittedAt: '2026-11-12T10:20:00.000Z',
    status: 'rejected',
    rejectionReason: 'The application needs a current establishment certificate before it can be approved.',
    statusHistory: [
      { status: 'pending', date: '2026-11-12T10:20:00.000Z', detail: 'Hospital application submitted.' },
      { status: 'rejected', date: '2026-11-14T08:50:00.000Z', detail: 'The application needs a current establishment certificate before it can be approved.' },
    ],
    active: false,
  },
  {
    id: 'platform-demo-coastal',
    name: 'Coastal Neuro & Care Hospital',
    registrationId: 'HN-REG-2026-0011',
    type: 'Multispeciality',
    address: '31 Coastal Road, South Chennai',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pincode: '600001',
    email: 'care@coastal-demo.example',
    phone: '+91 00000 00006',
    website: 'https://coastal-demo.example',
    administratorName: 'Dr. Prakash Iyer',
    administratorDesignation: 'Hospital Director',
    administratorEmail: 'prakash.iyer@coastal-demo.example',
    administratorPhone: '+91 00000 10006',
    registrationNumber: 'TN-MH-2009-651',
    registrationType: 'State Health Establishment',
    establishedYear: 2009,
    description: 'A fictional neurological care hospital supporting patients at every step.',
    departments: ['Neurology', 'Cardiology', 'Orthopedics'],
    facilities: ['Emergency Care', 'ICU', 'Diagnostic Imaging', 'Physiotherapy'],
    doctorCount: 18,
    submittedAt: '2026-11-08T14:10:00.000Z',
    status: 'approved',
    rejectionReason: '',
    statusHistory: [
      { status: 'pending', date: '2026-11-08T14:10:00.000Z', detail: 'Hospital application submitted.' },
      { status: 'approved', date: '2026-11-10T09:45:00.000Z', detail: 'Hospital registration approved.' },
    ],
    active: true,
  },
  {
    id: 'platform-demo-maple',
    name: 'Maple District General Hospital',
    registrationId: 'HN-REG-2026-0008',
    type: 'Government',
    address: '2 Civic Centre Road',
    city: 'Jaipur',
    state: 'Rajasthan',
    pincode: '302001',
    email: 'admin@maple-demo.example',
    phone: '+91 00000 00007',
    website: '',
    administratorName: 'Mr. Farhan Ali',
    administratorDesignation: 'Operations Administrator',
    administratorEmail: 'farhan.ali@maple-demo.example',
    administratorPhone: '+91 00000 10007',
    registrationNumber: 'RJ-GH-2001-083',
    registrationType: 'Government Health Facility',
    establishedYear: 2001,
    description: 'A fictional district hospital application serving as a review example.',
    departments: ['General Medicine', 'Cardiology', 'Pediatrics'],
    facilities: ['Emergency Care', 'Laboratory', 'Pharmacy'],
    doctorCount: 0,
    submittedAt: '2026-11-05T06:25:00.000Z',
    status: 'rejected',
    rejectionReason: 'The administrator details could not be matched to the submitted authorization letter.',
    statusHistory: [
      { status: 'pending', date: '2026-11-05T06:25:00.000Z', detail: 'Hospital application submitted.' },
      { status: 'rejected', date: '2026-11-07T12:05:00.000Z', detail: 'The administrator details could not be matched to the submitted authorization letter.' },
    ],
    active: false,
  },
  {
    id: 'platform-demo-pine',
    name: 'Pinecrest Medical Centre',
    registrationId: 'HN-REG-2026-0004',
    type: 'Private',
    address: '44 Orchard Road, North Campus',
    city: 'Kochi',
    state: 'Kerala',
    pincode: '682001',
    email: 'hello@pinecrest-demo.example',
    phone: '+91 00000 00008',
    website: 'https://pinecrest-demo.example',
    administratorName: 'Dr. Leena Varghese',
    administratorDesignation: 'Medical Superintendent',
    administratorEmail: 'leena.varghese@pinecrest-demo.example',
    administratorPhone: '+91 00000 10008',
    registrationNumber: 'KL-HE-2015-448',
    registrationType: 'State Health Establishment',
    establishedYear: 2015,
    description: 'A fictional private medical centre shown as a suspended directory example.',
    departments: ['General Medicine', 'Cardiology', 'Dermatology'],
    facilities: ['Emergency Care', 'ICU', 'Pharmacy'],
    doctorCount: 0,
    submittedAt: '2026-10-28T10:00:00.000Z',
    status: 'suspended',
    rejectionReason: 'Directory access is paused while the demo registration is reviewed.',
    statusHistory: [
      { status: 'pending', date: '2026-10-28T10:00:00.000Z', detail: 'Hospital application submitted.' },
      { status: 'approved', date: '2026-10-30T09:00:00.000Z', detail: 'Hospital registration approved.' },
      { status: 'suspended', date: '2026-11-02T13:20:00.000Z', detail: 'Directory access paused for a routine review.' },
    ],
    active: false,
  },
];

function isValidHospital(record) {
  return (
    record !== null &&
    typeof record === 'object' &&
    typeof record.id === 'string' &&
    typeof record.name === 'string' &&
    typeof record.active === 'boolean' &&
    typeof record.registrationId === 'string' &&
    typeof record.type === 'string' &&
    typeof record.address === 'string' &&
    typeof record.city === 'string' &&
    typeof record.state === 'string' &&
    typeof record.pincode === 'string' &&
    typeof record.email === 'string' &&
    typeof record.phone === 'string' &&
    typeof record.website === 'string' &&
    typeof record.administratorName === 'string' &&
    typeof record.administratorDesignation === 'string' &&
    typeof record.administratorEmail === 'string' &&
    typeof record.administratorPhone === 'string' &&
    typeof record.registrationNumber === 'string' &&
    typeof record.registrationType === 'string' &&
    Number.isInteger(record.establishedYear) &&
    typeof record.description === 'string' &&
    Array.isArray(record.departments) &&
    record.departments.every((item) => typeof item === 'string') &&
    Array.isArray(record.facilities) &&
    record.facilities.every((item) => typeof item === 'string') &&
    Number.isFinite(record.doctorCount) &&
    typeof record.submittedAt === 'string' &&
    platformHospitalStatuses.includes(record.status) &&
    typeof record.rejectionReason === 'string' &&
    Array.isArray(record.statusHistory) &&
    record.statusHistory.every((entry) => (
      entry && platformHospitalStatuses.includes(entry.status) &&
      typeof entry.date === 'string' && typeof entry.detail === 'string'
    ))
  );
}

export function readPlatformHospitals() {
  return readDemoRecords(PLATFORM_HOSPITALS_STORAGE_KEY, platformHospitalsDemo, isValidHospital);
}

export function savePlatformHospitals(hospitals) {
  saveDemoRecords(PLATFORM_HOSPITALS_STORAGE_KEY, PLATFORM_HOSPITALS_UPDATED_EVENT, hospitals);
}

export function createPlatformHospitalId() {
  return createDemoId('platform-hospital');
}
