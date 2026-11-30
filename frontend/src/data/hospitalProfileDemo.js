export const HOSPITAL_PROFILE_STORAGE_KEY = 'healthnav.hospitalProfile.demo.v1';
export const HOSPITAL_PROFILE_UPDATED_EVENT = 'healthnav:hospital-profile-updated';

export const hospitalProfileDemo = {
  name: 'HealthNav Demo Hospital',
  hospitalType: 'Multispeciality',
  establishedYear: '2008',
  registrationNumber: 'DEMO-HSP-2008-001',
  description:
    'A fictional multispeciality hospital focused on accessible, coordinated care for families across Bengaluru.',
  contactPhone: '+91 98765 43210',
  contactEmail: 'contact@healthnav-demo.example',
  website: 'https://healthnav-demo.example',
  address: '24 Sample Park Road, Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560038',
  latitude: '12.9784',
  longitude: '77.6408',
  totalBeds: '180',
  emergencyAvailable: true,
  available24Hours: false,
  openingTime: '06:00',
  closingTime: '22:00',
};

const profileTextFields = [
  'name',
  'hospitalType',
  'establishedYear',
  'registrationNumber',
  'description',
  'contactPhone',
  'contactEmail',
  'website',
  'address',
  'city',
  'state',
  'pincode',
  'latitude',
  'longitude',
  'totalBeds',
  'openingTime',
  'closingTime',
];

function isHospitalProfile(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    profileTextFields.every((field) => typeof value[field] === 'string') &&
    typeof value.emergencyAvailable === 'boolean' &&
    typeof value.available24Hours === 'boolean'
  );
}

export function readHospitalProfile() {
  try {
    const storedProfile = window.localStorage.getItem(HOSPITAL_PROFILE_STORAGE_KEY);
    if (!storedProfile) {
      return { profile: hospitalProfileDemo, error: '' };
    }

    const parsedProfile = JSON.parse(storedProfile);
    if (!isHospitalProfile(parsedProfile)) {
      return {
        profile: hospitalProfileDemo,
        error: 'Saved profile data could not be read. The demo profile is shown instead.',
      };
    }

    return {
      profile: { ...hospitalProfileDemo, ...parsedProfile },
      error: '',
    };
  } catch {
    return {
      profile: hospitalProfileDemo,
      error: 'Browser storage is unavailable. Profile changes may not persist.',
    };
  }
}

export function saveHospitalProfile(profile) {
  window.localStorage.setItem(HOSPITAL_PROFILE_STORAGE_KEY, JSON.stringify(profile));
}

export function publishHospitalProfileUpdate(profile) {
  window.dispatchEvent(
    new CustomEvent(HOSPITAL_PROFILE_UPDATED_EVENT, { detail: profile }),
  );
}

export function calculateHospitalProfileCompletion(profile, hasLogo, hasCover) {
  const requiredValues = [
    profile.name,
    profile.hospitalType,
    profile.establishedYear,
    profile.registrationNumber,
    profile.description,
    profile.contactPhone,
    profile.contactEmail,
    profile.address,
    profile.city,
    profile.state,
    profile.pincode,
    profile.totalBeds,
    profile.available24Hours ||
      (profile.openingTime && profile.closingTime),
  ];
  const completedItems = requiredValues.filter(Boolean).length + Number(hasLogo) + Number(hasCover);

  return Math.round((completedItems / (requiredValues.length + 2)) * 100);
}
