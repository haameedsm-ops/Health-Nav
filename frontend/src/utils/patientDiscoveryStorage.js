const STORAGE_PREFIX = 'healthnav:patient-discovery';
const MAX_RECENT = 6;

function getPatientKey(user) {
  const email = user?.email?.trim().toLowerCase();
  return email ? `${STORAGE_PREFIX}:${email}` : null;
}

function readState(user) {
  const key = getPatientKey(user);
  if (!key || typeof window === 'undefined') return { recent: [], savedHospitals: [], savedDoctors: [] };

  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) || '{}');
    return {
      recent: Array.isArray(parsed.recent) ? parsed.recent : [],
      savedHospitals: Array.isArray(parsed.savedHospitals) ? parsed.savedHospitals : [],
      savedDoctors: Array.isArray(parsed.savedDoctors) ? parsed.savedDoctors : [],
    };
  } catch {
    return { recent: [], savedHospitals: [], savedDoctors: [] };
  }
}

function writeState(user, state) {
  const key = getPatientKey(user);
  if (!key || typeof window === 'undefined') return;
  window.localStorage.setItem(key, JSON.stringify(state));
}

export function getPatientDiscoveryState(user) {
  return readState(user);
}

export function recordRecentHospital(user, hospital) {
  if (!user || !hospital?.id) return;
  const state = readState(user);
  const entry = {
    type: 'hospital',
    id: String(hospital.id),
    name: hospital.name,
    detail: hospital.city ? `${hospital.city}, ${hospital.state || ''}`.trim().replace(/,\s*$/, '') : 'Hospital profile',
    href: `/hospitals/${hospital.id}`,
    viewedAt: new Date().toISOString(),
  };
  const recent = [entry, ...state.recent.filter((item) => !(item.type === 'hospital' && item.id === entry.id))].slice(0, MAX_RECENT);
  writeState(user, { ...state, recent });
}

export function recordRecentDoctor(user, doctor) {
  if (!user || !doctor?.id) return;
  const state = readState(user);
  const entry = {
    type: 'doctor',
    id: String(doctor.id),
    name: doctor.display_name,
    detail: doctor.specialization || 'Doctor profile',
    href: `/doctors/${doctor.id}`,
    viewedAt: new Date().toISOString(),
  };
  const recent = [entry, ...state.recent.filter((item) => !(item.type === 'doctor' && item.id === entry.id))].slice(0, MAX_RECENT);
  writeState(user, { ...state, recent });
}

export function isPatientItemSaved(user, type, id) {
  const state = readState(user);
  const entries = type === 'hospital' ? state.savedHospitals : state.savedDoctors;
  return entries.some((item) => item.id === String(id));
}

export function toggleSavedPatientItem(user, type, item) {
  if (!user || !item?.id) return false;
  const state = readState(user);
  const key = type === 'hospital' ? 'savedHospitals' : 'savedDoctors';
  const entries = state[key];
  const id = String(item.id);
  const exists = entries.some((entry) => entry.id === id);
  const nextEntry = {
    type,
    id,
    name: item.name || item.display_name,
    detail: type === 'hospital'
      ? (item.city ? `${item.city}, ${item.state || ''}`.trim().replace(/,\s*$/, '') : 'Hospital profile')
      : (item.specialization || 'Doctor profile'),
    href: type === 'hospital' ? `/hospitals/${item.id}` : `/doctors/${item.id}`,
  };
  const nextEntries = exists
    ? entries.filter((entry) => entry.id !== id)
    : [nextEntry, ...entries].slice(0, MAX_RECENT);
  writeState(user, { ...state, [key]: nextEntries });
  return !exists;
}
