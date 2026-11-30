export const HOSPITAL_DOCTORS_STORAGE_KEY = 'healthnav.hospitalDoctors.demo.v1';
export const HOSPITAL_DOCTORS_UPDATED_EVENT = 'healthnav:hospital-doctors-updated';

export const hospitalDoctorsDemo = [
  {
    id: 'admin-demo-doctor-anaya',
    name: 'Dr. Anaya Rao',
    gender: 'Female',
    qualification: 'MBBS, MD (Cardiology)',
    specialization: 'Cardiology',
    department: 'Cardiology',
    experience: 14,
    consultationFee: 900,
    phone: '+91 98765 40101',
    email: 'anaya.rao@healthnav-demo.example',
    biography: 'A fictional cardiologist focused on preventive heart care and clear, collaborative treatment plans.',
    availableDays: ['Monday', 'Tuesday', 'Thursday', 'Friday'],
    startTime: '09:00',
    endTime: '13:00',
    active: true,
    image: '',
  },
  {
    id: 'admin-demo-doctor-kabir',
    name: 'Dr. Kabir Mehta',
    gender: 'Male',
    qualification: 'MBBS, DM (Neurology)',
    specialization: 'Neurology',
    department: 'Neurology',
    experience: 11,
    consultationFee: 1100,
    phone: '+91 98765 40102',
    email: 'kabir.mehta@healthnav-demo.example',
    biography: 'A fictional neurologist who supports patients through careful assessment and ongoing care.',
    availableDays: ['Monday', 'Wednesday', 'Friday'],
    startTime: '10:00',
    endTime: '14:00',
    active: true,
    image: '',
  },
  {
    id: 'admin-demo-doctor-meera',
    name: 'Dr. Meera Nair',
    gender: 'Female',
    qualification: 'MBBS, MD (General Medicine)',
    specialization: 'General Medicine',
    department: 'General Medicine',
    experience: 9,
    consultationFee: 650,
    phone: '+91 98765 40103',
    email: 'meera.nair@healthnav-demo.example',
    biography: 'A fictional physician with an interest in accessible primary and preventive healthcare.',
    availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    startTime: '08:30',
    endTime: '12:30',
    active: true,
    image: '',
  },
  {
    id: 'admin-demo-doctor-isha',
    name: 'Dr. Isha Kulkarni',
    gender: 'Female',
    qualification: 'MBBS, DCH, DNB (Pediatrics)',
    specialization: 'Pediatrics',
    department: 'Pediatrics',
    experience: 12,
    consultationFee: 750,
    phone: '+91 98765 40104',
    email: 'isha.kulkarni@healthnav-demo.example',
    biography: 'A fictional paediatrician providing family-centred care through childhood and adolescence.',
    availableDays: ['Tuesday', 'Wednesday', 'Thursday', 'Saturday'],
    startTime: '10:00',
    endTime: '15:00',
    active: true,
    image: '',
  },
  {
    id: 'admin-demo-doctor-vihaan',
    name: 'Dr. Vihaan Shah',
    gender: 'Male',
    qualification: 'MBBS, MS (Orthopedics)',
    specialization: 'Orthopedics',
    department: 'Orthopedics',
    experience: 16,
    consultationFee: 850,
    phone: '+91 98765 40105',
    email: 'vihaan.shah@healthnav-demo.example',
    biography: 'A fictional orthopaedic specialist supporting mobility, recovery and musculoskeletal health.',
    availableDays: ['Monday', 'Wednesday', 'Thursday', 'Saturday'],
    startTime: '11:00',
    endTime: '16:00',
    active: false,
    image: '',
  },
  {
    id: 'admin-demo-doctor-tara',
    name: 'Dr. Tara Menon',
    gender: 'Female',
    qualification: 'MBBS, MD (Dermatology)',
    specialization: 'Dermatology',
    department: 'Dermatology',
    experience: 8,
    consultationFee: 700,
    phone: '+91 98765 40106',
    email: 'tara.menon@healthnav-demo.example',
    biography: 'A fictional dermatologist who helps patients understand skin health and treatment options.',
    availableDays: ['Monday', 'Tuesday', 'Thursday', 'Friday'],
    startTime: '09:30',
    endTime: '13:30',
    active: false,
    image: '',
  },
];

function isValidDoctor(doctor) {
  return (
    doctor &&
    typeof doctor === 'object' &&
    typeof doctor.id === 'string' &&
    typeof doctor.name === 'string' &&
    typeof doctor.qualification === 'string' &&
    typeof doctor.specialization === 'string' &&
    typeof doctor.department === 'string' &&
    Number.isFinite(doctor.experience) &&
    Number.isFinite(doctor.consultationFee) &&
    typeof doctor.active === 'boolean' &&
    Array.isArray(doctor.availableDays)
  );
}

export function readHospitalDoctors() {
  try {
    const storedDoctors = window.localStorage.getItem(HOSPITAL_DOCTORS_STORAGE_KEY);
    if (!storedDoctors) return { doctors: hospitalDoctorsDemo, error: '' };

    const parsedDoctors = JSON.parse(storedDoctors);
    if (!Array.isArray(parsedDoctors) || !parsedDoctors.every(isValidDoctor)) {
      return {
        doctors: hospitalDoctorsDemo,
        error: 'Saved doctor demo data could not be read. The original demo list is shown.',
      };
    }

    return { doctors: parsedDoctors, error: '' };
  } catch {
    return {
      doctors: hospitalDoctorsDemo,
      error: 'Browser storage is unavailable. Doctor changes may not persist.',
    };
  }
}

export function saveHospitalDoctors(doctors) {
  window.localStorage.setItem(HOSPITAL_DOCTORS_STORAGE_KEY, JSON.stringify(doctors));
  window.dispatchEvent(new CustomEvent(HOSPITAL_DOCTORS_UPDATED_EVENT, { detail: doctors }));
}
