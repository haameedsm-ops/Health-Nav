import { readDemoRecords, saveDemoRecords } from './hospitalAdminDemoStorage';
import {
  HOSPITAL_DOCTOR_REQUESTS_STORAGE_KEY,
  HOSPITAL_DOCTOR_REQUESTS_UPDATED_EVENT,
} from './hospitalDoctorRequestsConstants';

export {
  HOSPITAL_DOCTOR_REQUESTS_STORAGE_KEY,
  HOSPITAL_DOCTOR_REQUESTS_UPDATED_EVENT,
};

export const hospitalDoctorRequestsDemo = [
  {
    id: 'admin-demo-doctor-request-anaya',
    name: 'Dr. Anaya Rao',
    email: 'anaya.rao@healthnav-demo.example',
    phone: '+91 98765 40101',
    specialization: 'Cardiology',
    qualification: 'MBBS, MD (Cardiology)',
    experience: 14,
    department: 'Cardiology',
    medicalRegistrationNumber: 'MH-MED-2014-0412',
    biography: 'A fictional cardiologist focused on preventive heart care and clear, collaborative treatment plans.',
    submittedAt: '2026-11-18T10:20:00.000Z',
    documents: ['Medical registration certificate.pdf', 'Cardiology qualification.pdf'],
    status: 'approved',
    rejectionReason: '',
    approvedDoctorId: 'admin-demo-doctor-anaya',
  },
  {
    id: 'admin-demo-doctor-request-kabir',
    name: 'Dr. Kabir Mehta',
    email: 'kabir.mehta@healthnav-demo.example',
    phone: '+91 98765 40102',
    specialization: 'Neurology',
    qualification: 'MBBS, DM (Neurology)',
    experience: 11,
    department: 'Neurology',
    medicalRegistrationNumber: 'GJ-MED-2015-0837',
    biography: 'A fictional neurologist who supports patients through careful assessment and ongoing care.',
    submittedAt: '2026-11-16T08:45:00.000Z',
    documents: ['Medical registration certificate.pdf', 'Neurology qualification.pdf'],
    status: 'approved',
    rejectionReason: '',
    approvedDoctorId: 'admin-demo-doctor-kabir',
  },
  {
    id: 'admin-demo-doctor-request-aditi',
    name: 'Dr. Aditi Deshmukh',
    email: 'aditi.deshmukh@healthnav-demo.example',
    phone: '+91 98765 40211',
    specialization: 'Cardiology',
    qualification: 'MBBS, MD (Medicine), DM (Cardiology)',
    experience: 8,
    department: 'Cardiology',
    medicalRegistrationNumber: 'MH-MED-2018-1142',
    biography: 'Fictional applicant interested in preventive cardiology and patient education.',
    submittedAt: '2026-11-26T09:10:00.000Z',
    documents: ['Medical registration certificate.pdf', 'Postgraduate degree.pdf'],
    status: 'pending',
    rejectionReason: '',
    approvedDoctorId: '',
  },
  {
    id: 'admin-demo-doctor-request-rohan',
    name: 'Dr. Rohan Iyer',
    email: 'rohan.iyer@healthnav-demo.example',
    phone: '+91 98765 40212',
    specialization: 'Orthopedics',
    qualification: 'MBBS, MS (Orthopedics)',
    experience: 10,
    department: 'Orthopedics',
    medicalRegistrationNumber: 'KA-MED-2016-0926',
    biography: 'Fictional applicant with an interest in mobility, sports injuries, and rehabilitation.',
    submittedAt: '2026-11-25T13:35:00.000Z',
    documents: ['Medical registration certificate.pdf', 'Orthopedics qualification.pdf'],
    status: 'pending',
    rejectionReason: '',
    approvedDoctorId: '',
  },
  {
    id: 'admin-demo-doctor-request-sana',
    name: 'Dr. Sana Qureshi',
    email: 'sana.qureshi@healthnav-demo.example',
    phone: '+91 98765 40213',
    specialization: 'Dermatology',
    qualification: 'MBBS, MD (Dermatology)',
    experience: 6,
    department: 'Dermatology',
    medicalRegistrationNumber: 'DL-MED-2020-0564',
    biography: 'Fictional applicant focused on evidence-informed skin care and clear treatment guidance.',
    submittedAt: '2026-11-24T11:05:00.000Z',
    documents: ['Medical registration certificate.pdf', 'Dermatology qualification.pdf'],
    status: 'pending',
    rejectionReason: '',
    approvedDoctorId: '',
  },
  {
    id: 'admin-demo-doctor-request-arjun',
    name: 'Dr. Arjun Sethi',
    email: 'arjun.sethi@healthnav-demo.example',
    phone: '+91 98765 40214',
    specialization: 'Pediatrics',
    qualification: 'MBBS, DCH, DNB (Pediatrics)',
    experience: 7,
    department: 'Pediatrics',
    medicalRegistrationNumber: 'RJ-MED-2019-0711',
    biography: 'Fictional applicant who values family-centred care through childhood and adolescence.',
    submittedAt: '2026-11-23T07:50:00.000Z',
    documents: ['Medical registration certificate.pdf', 'Pediatrics qualification.pdf'],
    status: 'pending',
    rejectionReason: '',
    approvedDoctorId: '',
  },
  {
    id: 'admin-demo-doctor-request-neelam',
    name: 'Dr. Neelam Bose',
    email: 'neelam.bose@healthnav-demo.example',
    phone: '+91 98765 40215',
    specialization: 'General Medicine',
    qualification: 'MBBS, MD (General Medicine)',
    experience: 12,
    department: 'General Medicine',
    medicalRegistrationNumber: 'WB-MED-2013-0228',
    biography: 'Fictional applicant with a focus on primary care and preventive health.',
    submittedAt: '2026-11-22T15:15:00.000Z',
    documents: ['Medical registration certificate.pdf', 'General medicine qualification.pdf'],
    status: 'pending',
    rejectionReason: '',
    approvedDoctorId: '',
  },
  {
    id: 'admin-demo-doctor-request-dev',
    name: 'Dr. Dev Patel',
    email: 'dev.patel@healthnav-demo.example',
    phone: '+91 98765 40216',
    specialization: 'Neurology',
    qualification: 'MBBS, MD (Medicine), DM (Neurology)',
    experience: 9,
    department: 'Neurology',
    medicalRegistrationNumber: 'GJ-MED-2017-1023',
    biography: 'Fictional applicant interested in thoughtful, continuity-focused neurological care.',
    submittedAt: '2026-11-21T12:40:00.000Z',
    documents: ['Medical registration certificate.pdf', 'Neurology qualification.pdf'],
    status: 'pending',
    rejectionReason: '',
    approvedDoctorId: '',
  },
  {
    id: 'admin-demo-doctor-request-kavya',
    name: 'Dr. Kavya Pillai',
    email: 'kavya.pillai@healthnav-demo.example',
    phone: '+91 98765 40217',
    specialization: 'Cardiology',
    qualification: 'MBBS, MD (Medicine)',
    experience: 5,
    department: 'Cardiology',
    medicalRegistrationNumber: 'KL-MED-2021-0345',
    biography: 'Fictional applicant with an interest in outpatient cardiac care.',
    submittedAt: '2026-11-14T09:30:00.000Z',
    documents: ['Medical registration certificate.pdf'],
    status: 'rejected',
    rejectionReason: 'The application needs a verifiable specialty qualification before it can be approved.',
    approvedDoctorId: '',
  },
  {
    id: 'admin-demo-doctor-request-sameer',
    name: 'Dr. Sameer Joshi',
    email: 'sameer.joshi@healthnav-demo.example',
    phone: '+91 98765 40218',
    specialization: 'General Medicine',
    qualification: 'MBBS',
    experience: 4,
    department: 'General Medicine',
    medicalRegistrationNumber: 'MH-MED-2022-0621',
    biography: 'Fictional applicant seeking to join the general medicine team.',
    submittedAt: '2026-11-12T14:00:00.000Z',
    documents: ['Medical registration certificate.pdf'],
    status: 'rejected',
    rejectionReason: 'The submitted application did not include the required postgraduate qualification details.',
    approvedDoctorId: '',
  },
];

const requestStatuses = ['pending', 'approved', 'rejected'];

function isValidDoctorRequest(record) {
  return (
    record !== null &&
    typeof record === 'object' &&
    typeof record.id === 'string' &&
    typeof record.name === 'string' &&
    typeof record.email === 'string' &&
    typeof record.phone === 'string' &&
    typeof record.specialization === 'string' &&
    typeof record.qualification === 'string' &&
    Number.isFinite(record.experience) &&
    typeof record.department === 'string' &&
    typeof record.medicalRegistrationNumber === 'string' &&
    typeof record.biography === 'string' &&
    typeof record.submittedAt === 'string' &&
    Array.isArray(record.documents) &&
    record.documents.every((document) => typeof document === 'string') &&
    requestStatuses.includes(record.status) &&
    typeof record.rejectionReason === 'string' &&
    typeof record.approvedDoctorId === 'string'
  );
}

export function readHospitalDoctorRequests() {
  return readDemoRecords(
    HOSPITAL_DOCTOR_REQUESTS_STORAGE_KEY,
    hospitalDoctorRequestsDemo,
    isValidDoctorRequest,
  );
}

export function saveHospitalDoctorRequests(requests) {
  saveDemoRecords(
    HOSPITAL_DOCTOR_REQUESTS_STORAGE_KEY,
    HOSPITAL_DOCTOR_REQUESTS_UPDATED_EVENT,
    requests,
  );
}
