import api from './api';
import { getApiResults } from './hospitalService';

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
  const results = getApiResults(data);
  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    results,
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
