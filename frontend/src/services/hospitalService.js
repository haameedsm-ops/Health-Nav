import api from './api';

export const HOSPITAL_DOCTOR_REQUESTS_CHANGED_EVENT = 'healthnav:hospital-doctor-requests-changed';

export function getApiResults(data) {
  if (Array.isArray(data)) return data;
  return data?.results || [];
}

export function normalizeHospital(hospital) {
  return {
    ...hospital,
    id: hospital.id,
    type: hospital.hospital_type || hospital.type || '',
    phone: hospital.contact_phone || '',
    email: hospital.contact_email || '',
    departments: hospital.departments || [],
    facilities: hospital.facilities || [],
    services: hospital.services || [],
  };
}

export async function listHospitals(params = {}, options = {}) {
  const { data } = await api.get('/hospitals/', { params, ...options });
  return {
    count: data?.count ?? getApiResults(data).length,
    next: data?.next || null,
    previous: data?.previous || null,
    results: getApiResults(data).map(normalizeHospital),
  };
}

export async function listAllHospitals(params = {}, options = {}) {
  const results = [];
  let page = 1;
  let count = 0;
  let hasNext = true;
  const pageSize = params.page_size || 100;
  while (hasNext) {
    const response = await listHospitals({ ...params, page, page_size: pageSize }, options);
    results.push(...response.results);
    count = response.count;
    hasNext = Boolean(response.next);
    page += 1;
  }
  return { count, results };
}

export async function getHospital(id) {
  const { data } = await api.get(`/hospitals/${id}/`);
  return normalizeHospital(data);
}

export async function getHospitalCollections(id) {
  const paths = [
    ['departments', `/public/hospitals/${id}/departments/`],
    ['facilities', `/public/hospitals/${id}/facilities/`],
    ['services', `/public/hospitals/${id}/services/`],
    ['diagnostics', `/public/hospitals/${id}/diagnostics/`],
  ];

  const entries = await Promise.all(
    paths.map(async ([key, path]) => {
      const { data } = await api.get(path);
      return [key, getApiResults(data)];
    }),
  );
  return Object.fromEntries(entries);
}

export async function listPublicHospitalDepartments(id, options = {}) {
  const { data } = await api.get(`/public/hospitals/${id}/departments/`, options);
  return getApiResults(data);
}

export async function listMyHospitalApplications(options = {}) {
  const { data } = await api.get('/hospitals/my-application/', options);
  return getApiResults(data);
}

export async function respondToHospitalApplication(hospitalId, payload, options = {}) {
  const { data } = await api.post(
    `/hospitals/${hospitalId}/application-response/`,
    payload,
    {
      ...options,
      headers: { 'Content-Type': 'multipart/form-data', ...options.headers },
    },
  );
  return data;
}

export async function listHospitalDoctorRequests(hospitalId, params = {}, options = {}) {
  const { data } = await api.get(`/hospitals/${hospitalId}/doctor-requests/`, { params, ...options });
  const results = getApiResults(data);
  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    previous: data?.previous || null,
    results,
  };
}

export async function decideHospitalDoctorRequest(hospitalId, requestId, decision, reason = '') {
  if (decision !== 'approve' && decision !== 'reject') {
    throw new Error('Unsupported doctor affiliation decision.');
  }
  const endpoint = decision === 'approve' ? 'approve' : 'reject';
  const { data } = await api.post(
    `/hospitals/${hospitalId}/doctor-requests/${requestId}/${endpoint}/`,
    decision === 'reject' ? { reason } : {},
  );
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(HOSPITAL_DOCTOR_REQUESTS_CHANGED_EVENT));
  }
  return data;
}
