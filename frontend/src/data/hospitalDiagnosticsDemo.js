import { readDemoRecords, saveDemoRecords } from './hospitalAdminDemoStorage';

export const HOSPITAL_DIAGNOSTICS_STORAGE_KEY = 'healthnav.hospitalDiagnostics.demo.v1';
export const HOSPITAL_DIAGNOSTICS_UPDATED_EVENT = 'healthnav:hospital-diagnostics-updated';

export const diagnosticCategories = [
  'Blood Tests',
  'Urine Tests',
  'Imaging',
  'Cardiology',
  'Pathology',
  'Microbiology',
  'Other',
];

export const hospitalDiagnosticsDemo = [
  { id: 'admin-demo-diagnostic-cbc', name: 'Complete Blood Count', code: 'BLD-CBC-001', category: 'Blood Tests', departmentId: 'admin-demo-dept-general-medicine', sampleType: 'Whole blood (EDTA)', preparation: 'No fasting required.', turnaroundTime: '4 hours', price: 450, description: 'Measures red cells, white cells, haemoglobin, and platelets.', available: true },
  { id: 'admin-demo-diagnostic-fbs', name: 'Fasting Blood Sugar', code: 'BLD-FBS-002', category: 'Blood Tests', departmentId: 'admin-demo-dept-general-medicine', sampleType: 'Fasting blood sample', preparation: 'Fast for 8–10 hours; water is permitted.', turnaroundTime: '3 hours', price: 180, description: 'Measures blood glucose after an overnight fast.', available: true },
  { id: 'admin-demo-diagnostic-lipid', name: 'Lipid Profile', code: 'BLD-LIP-003', category: 'Blood Tests', departmentId: 'admin-demo-dept-general-medicine', sampleType: 'Serum', preparation: 'Fast for 9–12 hours unless advised otherwise.', turnaroundTime: '6 hours', price: 750, description: 'Provides a sample profile of cholesterol and triglyceride levels.', available: true },
  { id: 'admin-demo-diagnostic-thyroid', name: 'Thyroid Profile (T3, T4, TSH)', code: 'BLD-THY-004', category: 'Blood Tests', departmentId: 'admin-demo-dept-general-medicine', sampleType: 'Serum', preparation: 'No fasting required. Follow clinician instructions for medicines.', turnaroundTime: 'Same day', price: 680, description: 'A fictional sample panel for thyroid function assessment.', available: true },
  { id: 'admin-demo-diagnostic-urine', name: 'Urine Routine & Microscopy', code: 'URN-RME-005', category: 'Urine Tests', departmentId: 'admin-demo-dept-general-medicine', sampleType: 'Midstream urine', preparation: 'Use a clean collection container and provide a fresh sample.', turnaroundTime: '4 hours', price: 220, description: 'Routine chemical and microscopic examination of a urine sample.', available: true },
  { id: 'admin-demo-diagnostic-culture', name: 'Urine Culture', code: 'MIC-URC-006', category: 'Microbiology', departmentId: 'admin-demo-dept-general-medicine', sampleType: 'Midstream urine', preparation: 'Collect before starting antibiotics when possible.', turnaroundTime: '2-3 days', price: 850, description: 'Fictional culture service to identify common urinary pathogens.', available: true },
  { id: 'admin-demo-diagnostic-ecg', name: '12-Lead ECG', code: 'CAR-ECG-007', category: 'Cardiology', departmentId: 'admin-demo-dept-cardiology', sampleType: 'Not applicable', preparation: 'Wear comfortable clothing; avoid applying lotion to the chest.', turnaroundTime: '30 minutes', price: 550, description: 'Records the heart’s electrical activity for clinician review.', available: true },
  { id: 'admin-demo-diagnostic-echo', name: '2D Echocardiogram', code: 'CAR-ECH-008', category: 'Cardiology', departmentId: 'admin-demo-dept-cardiology', sampleType: 'Not applicable', preparation: 'No special preparation is usually required.', turnaroundTime: 'Same day', price: 2200, description: 'Ultrasound imaging of the heart; fictional demo service.', available: false },
  { id: 'admin-demo-diagnostic-xray', name: 'Chest X-Ray (PA View)', code: 'IMG-CXR-009', category: 'Imaging', departmentId: 'admin-demo-dept-general-medicine', sampleType: 'Not applicable', preparation: 'Remove metal objects from the chest area; inform staff if pregnant.', turnaroundTime: '2 hours', price: 700, description: 'Single-view digital chest radiograph for demonstration purposes.', available: true },
  { id: 'admin-demo-diagnostic-usg', name: 'Ultrasound Abdomen', code: 'IMG-USG-010', category: 'Imaging', departmentId: '', sampleType: 'Not applicable', preparation: 'A 6-hour fast may be advised; follow the referring clinician’s instructions.', turnaroundTime: 'Same day', price: 1800, description: 'Fictional abdominal ultrasound listing with sample preparation guidance.', available: true },
  { id: 'admin-demo-diagnostic-ct', name: 'CT Brain (Non-Contrast)', code: 'IMG-CTB-011', category: 'Imaging', departmentId: 'admin-demo-dept-neurology', sampleType: 'Not applicable', preparation: 'Inform staff about pregnancy or prior imaging concerns.', turnaroundTime: '4 hours', price: 3800, description: 'Non-contrast CT imaging sample entry for the fictional hospital.', available: true },
  { id: 'admin-demo-diagnostic-biopsy', name: 'Tissue Biopsy & Histopathology', code: 'PAT-HPE-012', category: 'Pathology', departmentId: '', sampleType: 'Tissue specimen', preparation: 'Preparation depends on the procedure; follow the care team’s instructions.', turnaroundTime: '3-5 days', price: 2400, description: 'Fictional pathology processing and reporting service.', available: false },
  { id: 'admin-demo-diagnostic-stool', name: 'Stool Routine Examination', code: 'MIC-STL-013', category: 'Microbiology', departmentId: 'admin-demo-dept-general-medicine', sampleType: 'Fresh stool sample', preparation: 'Collect in a clean, dry container; avoid mixing with water or urine.', turnaroundTime: 'Same day', price: 300, description: 'Routine sample examination for the fictional demo directory.', available: true },
  { id: 'admin-demo-diagnostic-vitd', name: 'Vitamin D (25-OH)', code: 'BLD-VTD-014', category: 'Blood Tests', departmentId: 'admin-demo-dept-general-medicine', sampleType: 'Serum', preparation: 'No fasting required.', turnaroundTime: '1 day', price: 1200, description: 'Sample test listing for vitamin D level measurement.', available: true },
];

function isValidDiagnostic(record) {
  return (
    record !== null &&
    typeof record === 'object' &&
    typeof record.id === 'string' &&
    typeof record.name === 'string' &&
    typeof record.available === 'boolean' &&
    typeof record.code === 'string' &&
    typeof record.category === 'string' &&
    typeof record.departmentId === 'string' &&
    typeof record.sampleType === 'string' &&
    typeof record.preparation === 'string' &&
    typeof record.turnaroundTime === 'string' &&
    Number.isFinite(record.price) &&
    typeof record.description === 'string'
  );
}

export function readHospitalDiagnostics() {
  return readDemoRecords(
    HOSPITAL_DIAGNOSTICS_STORAGE_KEY,
    hospitalDiagnosticsDemo,
    isValidDiagnostic,
  );
}

export function saveHospitalDiagnostics(diagnostics) {
  saveDemoRecords(
    HOSPITAL_DIAGNOSTICS_STORAGE_KEY,
    HOSPITAL_DIAGNOSTICS_UPDATED_EVENT,
    diagnostics,
  );
}
