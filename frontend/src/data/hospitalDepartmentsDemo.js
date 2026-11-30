import { hospitalDoctorsDemo } from './hospitalDoctorsDemo';
import { isValidDemoRecord, readDemoRecords, saveDemoRecords } from './hospitalAdminDemoStorage';

export const HOSPITAL_DEPARTMENTS_STORAGE_KEY = 'healthnav.hospitalDepartments.demo.v1';
export const HOSPITAL_DEPARTMENTS_UPDATED_EVENT = 'healthnav:hospital-departments-updated';

export const hospitalDepartmentsDemo = [
  {
    id: 'admin-demo-dept-cardiology',
    name: 'Cardiology',
    description: 'Heart and circulation care, including preventive assessment and follow-up.',
    icon: 'heart',
    doctorIds: hospitalDoctorsDemo.filter((doctor) => doctor.department === 'Cardiology').map((doctor) => doctor.id),
    active: true,
  },
  {
    id: 'admin-demo-dept-dermatology',
    name: 'Dermatology',
    description: 'Care and guidance for skin health, conditions and ongoing wellbeing.',
    icon: 'sparkles',
    doctorIds: hospitalDoctorsDemo.filter((doctor) => doctor.department === 'Dermatology').map((doctor) => doctor.id),
    active: true,
  },
  {
    id: 'admin-demo-dept-general-medicine',
    name: 'General Medicine',
    description: 'Primary and adult medical care, including preventive and long-term support.',
    icon: 'stethoscope',
    doctorIds: hospitalDoctorsDemo.filter((doctor) => doctor.department === 'General Medicine').map((doctor) => doctor.id),
    active: true,
  },
  {
    id: 'admin-demo-dept-neurology',
    name: 'Neurology',
    description: 'Assessment and care for the brain, spine and nervous system.',
    icon: 'brain',
    doctorIds: hospitalDoctorsDemo.filter((doctor) => doctor.department === 'Neurology').map((doctor) => doctor.id),
    active: true,
  },
  {
    id: 'admin-demo-dept-orthopedics',
    name: 'Orthopedics',
    description: 'Support for bones, joints, mobility and musculoskeletal recovery.',
    icon: 'bone',
    doctorIds: hospitalDoctorsDemo.filter((doctor) => doctor.department === 'Orthopedics').map((doctor) => doctor.id),
    active: true,
  },
  {
    id: 'admin-demo-dept-pediatrics',
    name: 'Pediatrics',
    description: 'Healthcare for infants, children and adolescents, with family-centred support.',
    icon: 'baby',
    doctorIds: hospitalDoctorsDemo.filter((doctor) => doctor.department === 'Pediatrics').map((doctor) => doctor.id),
    active: false,
  },
];

function isValidDepartment(record) {
  return (
    isValidDemoRecord(record) &&
    typeof record.description === 'string' &&
    typeof record.icon === 'string' &&
    Array.isArray(record.doctorIds) &&
    record.doctorIds.every((doctorId) => typeof doctorId === 'string')
  );
}

export function readHospitalDepartments() {
  return readDemoRecords(
    HOSPITAL_DEPARTMENTS_STORAGE_KEY,
    hospitalDepartmentsDemo,
    isValidDepartment,
  );
}

export function saveHospitalDepartments(departments) {
  saveDemoRecords(
    HOSPITAL_DEPARTMENTS_STORAGE_KEY,
    HOSPITAL_DEPARTMENTS_UPDATED_EVENT,
    departments,
  );
}
