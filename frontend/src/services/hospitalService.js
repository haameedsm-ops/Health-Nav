import api from './api';
import { InvalidApiResponseError, readPaginatedResponse } from './apiResponse';
import { fetchAllPages } from './paginatedResults';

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
  const response = readPaginatedResponse(data, 'hospital list');
  if (response.results.some((hospital) => !Number.isInteger(hospital.id) || typeof hospital.name !== 'string')) {
    throw new InvalidApiResponseError('hospital list');
  }
  return { ...response, results: response.results.map(normalizeHospital) };
}

export async function listPublicDepartments(options = {}) {
  const { results } = await fetchAllPages(async (page, pageSize) => {
    const { data } = await api.get('/hospitals/public/departments/', {
      params: { page, page_size: pageSize },
      ...options,
    });
    const response = readPaginatedResponse(data, 'department list');
    if (response.results.some((department) => (
      typeof department.name !== 'string'
      || typeof department.slug !== 'string'
      || !Number.isInteger(department.hospital_count)
      || department.hospital_count < 1
    ))) {
      throw new InvalidApiResponseError('department list');
    }
    return response;
  });
  return results;
}

export async function getPublicHospitalFilterOptions(options = {}) {
  const { data } = await api.get('/hospitals/public/filter-options/', options);
  const validOptions = (values) => (
    Array.isArray(values) && values.every((value) => typeof value === 'string')
  );
  if (
    !data
    || typeof data !== 'object'
    || Array.isArray(data)
    || !validOptions(data.types)
    || !validOptions(data.facilities)
  ) {
    throw new InvalidApiResponseError('hospital filter options');
  }
  return data;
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

  const [entries, affiliatedDoctors] = await Promise.all([
    Promise.all(
    paths.map(async ([key, path]) => {
      const { data } = await api.get(path);
      return [key, getApiResults(data)];
    })),
    fetchAllPages(async (page, pageSize) => {
      const { data } = await api.get('/public/doctors/', {
        params: { hospital: id, page, page_size: pageSize },
      });
      return {
        count: data?.count ?? getApiResults(data).length,
        next: data?.next || null,
        results: getApiResults(data),
      };
    }),
  ]);
  return Object.fromEntries([...entries, ['affiliated_doctors', affiliatedDoctors.results]]);
}

export async function listPublicHospitalDepartments(id, options = {}) {
  const { data } = await api.get(`/public/hospitals/${id}/departments/`, options);
  return getApiResults(data);
}

export async function listPublicHospitalDoctorListings(id, options = {}) {
  const { results } = await fetchAllPages(async (page, pageSize) => {
    const { data } = await api.get('/public/doctors/hospital-listings/', {
      params: { hospital: id, page, page_size: pageSize },
      ...options,
    });
    return {
      count: data?.count ?? getApiResults(data).length,
      next: data?.next || null,
      results: getApiResults(data),
    };
  });
  return results;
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
  const response = readPaginatedResponse(data, 'hospital doctor requests');
  return {
    count: response.count,
    next: response.next,
    previous: response.previous,
    results: response.results,
  };
}

export async function searchHospitalDoctors(hospitalId, search = '', options = {}) {
  return fetchAllPages(async (page, pageSize) => {
    const { data } = await api.get(`/hospitals/${hospitalId}/doctor-directory/`, {
      params: { search, page, page_size: pageSize },
      ...options,
    });
    return readPaginatedResponse(data, 'hospital doctor directory');
  });
}

export async function listHospitalDoctorInvitations(hospitalId, params = {}, options = {}) {
  const { data } = await api.get(`/hospitals/${hospitalId}/doctor-invitations/`, { params, ...options });
  const response = readPaginatedResponse(data, 'hospital doctor invitations');
  return {
    count: response.count,
    next: response.next,
    results: response.results,
  };
}

export async function listAllHospitalDoctorInvitations(hospitalId, params = {}, options = {}) {
  return fetchAllPages(
    (page, pageSize) => listHospitalDoctorInvitations(
      hospitalId,
      { ...params, page, page_size: pageSize },
      options,
    ),
  );
}

export async function createHospitalDoctorInvitation(hospitalId, payload, options = {}) {
  const { data } = await api.post(`/hospitals/${hospitalId}/doctor-invitations/`, payload, options);
  return data;
}

export async function cancelHospitalDoctorInvitation(hospitalId, invitationId, options = {}) {
  const { data } = await api.post(
    `/hospitals/${hospitalId}/doctor-invitations/${invitationId}/cancel/`,
    {},
    options,
  );
  return data;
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

export async function requestHospitalAffiliationEnd(hospitalId, affiliationId, reason) {
  const { data } = await api.post(
    `/hospitals/${hospitalId}/doctor-requests/${affiliationId}/end/`,
    { reason },
  );
  return data;
}

export async function respondToHospitalAffiliationEnd(hospitalId, affiliationId, action, reason = '') {
  const { data } = await api.post(
    `/hospitals/${hospitalId}/doctor-requests/${affiliationId}/respond-ending/`,
    { action, reason },
  );
  return data;
}
