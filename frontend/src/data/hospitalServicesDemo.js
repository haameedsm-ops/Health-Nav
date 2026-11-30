import { isValidDemoRecord, readDemoRecords, saveDemoRecords } from './hospitalAdminDemoStorage';

export const HOSPITAL_SERVICES_STORAGE_KEY = 'healthnav.hospitalServices.demo.v1';
export const HOSPITAL_SERVICES_UPDATED_EVENT = 'healthnav:hospital-services-updated';

export const serviceCategories = [
  'Consultation',
  'Diagnostics',
  'Imaging',
  'Laboratory',
  'Treatment',
  'Other',
];

export const serviceTypes = ['Consultation', 'Diagnostic', 'Other'];

export const hospitalServicesDemo = [
  { id: 'admin-demo-service-general-consult', name: 'General Consultation', category: 'Consultation', departmentId: 'admin-demo-dept-general-medicine', serviceType: 'Consultation', price: 650, duration: 20, description: 'Initial consultation with a general medicine clinician.', doctorId: 'admin-demo-doctor-meera', active: true },
  { id: 'admin-demo-service-cardiology-consult', name: 'Cardiology Consultation', category: 'Consultation', departmentId: 'admin-demo-dept-cardiology', serviceType: 'Consultation', price: 900, duration: 30, description: 'Specialist consultation for heart health and cardiovascular concerns.', doctorId: 'admin-demo-doctor-anaya', active: true },
  { id: 'admin-demo-service-dermatology-consult', name: 'Dermatology Consultation', category: 'Consultation', departmentId: 'admin-demo-dept-dermatology', serviceType: 'Consultation', price: 700, duration: 20, description: 'Consultation for skin, hair and nail health.', doctorId: 'admin-demo-doctor-tara', active: true },
  { id: 'admin-demo-service-orthopedic-consult', name: 'Orthopedic Consultation', category: 'Consultation', departmentId: 'admin-demo-dept-orthopedics', serviceType: 'Consultation', price: 850, duration: 30, description: 'Assessment for joint, bone and mobility concerns.', doctorId: 'admin-demo-doctor-vihaan', active: true },
  { id: 'admin-demo-service-neurology-consult', name: 'Neurology Consultation', category: 'Consultation', departmentId: 'admin-demo-dept-neurology', serviceType: 'Consultation', price: 1100, duration: 30, description: 'Specialist consultation for neurological symptoms and care.', doctorId: 'admin-demo-doctor-kabir', active: true },
  { id: 'admin-demo-service-pediatric-consult', name: 'Pediatric Consultation', category: 'Consultation', departmentId: 'admin-demo-dept-pediatrics', serviceType: 'Consultation', price: 750, duration: 25, description: 'Child health consultation with family-centred guidance.', doctorId: 'admin-demo-doctor-isha', active: true },
  { id: 'admin-demo-service-gynecology-consult', name: 'Gynecology Consultation', category: 'Consultation', departmentId: '', serviceType: 'Consultation', price: 800, duration: 30, description: 'Fictional outpatient consultation service.', doctorId: '', active: false },
  { id: 'admin-demo-service-followup', name: 'Follow-up Consultation', category: 'Consultation', departmentId: 'admin-demo-dept-general-medicine', serviceType: 'Consultation', price: 350, duration: 15, description: 'Brief review visit following an earlier consultation.', doctorId: '', active: true },
  { id: 'admin-demo-service-blood-test', name: 'Blood Test', category: 'Laboratory', departmentId: '', serviceType: 'Diagnostic', price: 450, duration: 30, description: 'Routine sample collection and laboratory blood panel.', doctorId: '', active: true },
  { id: 'admin-demo-service-ecg', name: 'ECG', category: 'Diagnostics', departmentId: 'admin-demo-dept-cardiology', serviceType: 'Diagnostic', price: 600, duration: 20, description: 'Electrocardiogram recording for clinical review.', doctorId: '', active: true },
  { id: 'admin-demo-service-xray', name: 'X-Ray', category: 'Imaging', departmentId: 'admin-demo-dept-orthopedics', serviceType: 'Diagnostic', price: 900, duration: 25, description: 'Digital X-ray imaging; price varies by study.', doctorId: '', active: true },
  { id: 'admin-demo-service-ultrasound', name: 'Ultrasound', category: 'Imaging', departmentId: '', serviceType: 'Diagnostic', price: 1400, duration: 40, description: 'Scheduled ultrasound imaging service.', doctorId: '', active: false },
  { id: 'admin-demo-service-ct', name: 'CT Scan', category: 'Imaging', departmentId: '', serviceType: 'Diagnostic', price: 4500, duration: 45, description: 'Computed tomography imaging by referral.', doctorId: '', active: true },
  { id: 'admin-demo-service-mri', name: 'MRI Scan', category: 'Imaging', departmentId: 'admin-demo-dept-neurology', serviceType: 'Diagnostic', price: 7500, duration: 60, description: 'Magnetic resonance imaging appointment.', doctorId: '', active: false },
  { id: 'admin-demo-service-physio', name: 'Physiotherapy', category: 'Treatment', departmentId: 'admin-demo-dept-orthopedics', serviceType: 'Other', price: 1000, duration: 45, description: 'Guided movement and rehabilitation session.', doctorId: '', active: true },
];

function isValidService(record) {
  return (
    isValidDemoRecord(record) &&
    typeof record.category === 'string' &&
    typeof record.departmentId === 'string' &&
    typeof record.serviceType === 'string' &&
    Number.isFinite(record.price) &&
    (record.duration === null || Number.isFinite(record.duration)) &&
    typeof record.description === 'string' &&
    typeof record.doctorId === 'string'
  );
}

export function readHospitalServices() {
  return readDemoRecords(
    HOSPITAL_SERVICES_STORAGE_KEY,
    hospitalServicesDemo,
    isValidService,
  );
}

export function saveHospitalServices(services) {
  saveDemoRecords(
    HOSPITAL_SERVICES_STORAGE_KEY,
    HOSPITAL_SERVICES_UPDATED_EVENT,
    services,
  );
}
