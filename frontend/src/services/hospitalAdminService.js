import api from './api';
import { getApiResults } from './hospitalService';
import { fetchAllPages } from './paginatedResults';

const resourcePaths = {
  departments: 'departments',
  facilities: 'facilities',
  services: 'services',
  diagnostics: 'diagnostics',
};

function getResourcePath(hospitalId, resource) {
  const path = resourcePaths[resource];
  if (!path) throw new Error(`Unsupported hospital resource: ${resource}`);
  return `/hospitals/${hospitalId}/${path}/`;
}

export async function getHospitalProfile(hospitalId, options = {}) {
  const { data } = await api.get(`/hospitals/${hospitalId}/profile/`, options);
  return data;
}

export async function listHospitalActivity(hospitalId, options = {}) {
  const { data } = await api.get(`/hospitals/${hospitalId}/activity/`, options);
  if (!Array.isArray(data)) throw new Error('Hospital activity response was invalid.');
  return data;
}

export async function updateHospitalProfile(hospitalId, payload, options = {}) {
  const { data } = await api.patch(`/hospitals/${hospitalId}/profile/`, payload, options);
  return data;
}

export async function listHospitalResources(hospitalId, resource, params = {}, options = {}) {
  const { data } = await api.get(getResourcePath(hospitalId, resource), { params, ...options });
  const results = getApiResults(data);
  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    results,
  };
}

export async function listAllHospitalResources(hospitalId, resource, options = {}) {
  const results = [];
  let page = 1;
  let count = 0;
  let hasNext = true;
  while (hasNext) {
    const response = await listHospitalResources(
      hospitalId,
      resource,
      { page, page_size: 100 },
      options,
    );
    results.push(...response.results);
    count = response.count;
    hasNext = Boolean(response.next);
    page += 1;
  }
  return { count, results };
}

export async function createHospitalResource(hospitalId, resource, payload, options = {}) {
  const { data } = await api.post(getResourcePath(hospitalId, resource), payload, options);
  return data;
}

export async function updateHospitalResource(hospitalId, resource, id, payload, options = {}) {
  const { data } = await api.patch(`${getResourcePath(hospitalId, resource)}${id}/`, payload, options);
  return data;
}

export async function deactivateHospitalResource(hospitalId, resource, id, options = {}) {
  await api.delete(`${getResourcePath(hospitalId, resource)}${id}/`, options);
}

export async function listHospitalDoctors(hospitalId, params = {}, options = {}) {
  const { data } = await api.get(`/hospitals/${hospitalId}/doctors/`, { params, ...options });
  const response = readPaginatedResponse(data, 'hospital doctors');
  return {
    count: response.count,
    next: response.next,
    results: response.results,
  };
}

export async function listAllHospitalDoctors(hospitalId, options = {}) {
  const results = [];
  let page = 1;
  let count = 0;
  let hasNext = true;
  while (hasNext) {
    const response = await listHospitalDoctors(
      hospitalId,
      { page, page_size: 100 },
      options,
    );
    results.push(...response.results);
    count = response.count;
    hasNext = Boolean(response.next);
    page += 1;
  }
  return { count, results };
}

export async function listHospitalDoctorListings(hospitalId, params = {}, options = {}) {
  const { data } = await api.get(`/hospitals/${hospitalId}/doctor-listings/`, { params, ...options });
  const results = getApiResults(data);
  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    results,
  };
}

export async function listAllHospitalDoctorListings(hospitalId, options = {}) {
  return fetchAllPages(
    (page, pageSize) => listHospitalDoctorListings(hospitalId, { page, page_size: pageSize }, options),
  );
}

export async function createHospitalDoctorListing(hospitalId, payload, options = {}) {
  const { data } = await api.post(`/hospitals/${hospitalId}/doctor-listings/`, payload, options);
  return data;
}

export async function updateHospitalDoctorListing(hospitalId, listingId, payload, options = {}) {
  const { data } = await api.patch(
    `/hospitals/${hospitalId}/doctor-listings/${listingId}/`,
    payload,
    options,
  );
  return data;
}

export async function listHospitalDoctorListingClaims(hospitalId, params = {}, options = {}) {
  const { data } = await api.get(
    `/hospitals/${hospitalId}/doctor-listing-claims/`,
    { params, ...options },
  );
  const results = getApiResults(data);
  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    results,
  };
}

export async function listAllHospitalDoctorListingClaims(hospitalId, options = {}) {
  return fetchAllPages(
    (page, pageSize) => listHospitalDoctorListingClaims(hospitalId, { page, page_size: pageSize }, options),
  );
}

export async function decideHospitalDoctorListingClaim(hospitalId, claimId, decision, reason = '') {
  if (!['approve', 'reject'].includes(decision)) {
    throw new Error('Unsupported doctor listing claim decision.');
  }
  const { data } = await api.post(
    `/hospitals/${hospitalId}/doctor-listing-claims/${claimId}/${decision}/`,
    reason ? { reason } : {},
  );
  return data;
}
