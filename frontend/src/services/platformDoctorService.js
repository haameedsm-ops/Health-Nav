import api from './api';
import { fetchAllPages } from './paginatedResults';

function getResults(data) {
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.results) ? data.results : [];
}

export async function listPlatformDoctorVerifications(params = {}, options = {}) {
  const { data } = await api.get('/platform/doctors/registrations/', { params, ...options });
  const results = getResults(data);
  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    previous: data?.previous || null,
    results,
  };
}

export async function getPlatformDoctorVerification(id, options = {}) {
  const { data } = await api.get(`/platform/doctors/registrations/${id}/`, options);
  return data;
}

export async function reviewPlatformDoctorVerification(id, action, reason = '') {
  const actions = {
    approve: 'approve',
    reject: 'reject',
    request_information: 'request-information',
  };
  const route = actions[action];
  if (!route) throw new Error(`Unsupported professional verification action: ${action}`);
  const { data } = await api.post(
    `/platform/doctors/registrations/${id}/${route}/`,
    reason ? { reason } : {},
  );
  return data;
}

export async function resendPlatformDoctorActivation(id) {
  const { data } = await api.post(`/platform/doctors/registrations/${id}/activation/resend/`);
  return data;
}

export async function downloadPlatformDoctorVerificationDocument(doctorId, documentId, options = {}) {
  const response = await api.get(
    `/platform/doctors/registrations/${doctorId}/documents/${documentId}/`,
    { ...options, responseType: 'blob' },
  );
  return response.data;
}

export async function listPlatformDoctorListingClaimDisputes(params = {}, options = {}) {
  const { data } = await api.get('/platform/doctors/listing-claims/disputes/', { params, ...options });
  const results = getResults(data);
  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    previous: data?.previous || null,
    results,
  };
}

export async function listAllPlatformDoctorListingClaimDisputes(options = {}) {
  return fetchAllPages(
    (page, pageSize) => listPlatformDoctorListingClaimDisputes({ page, page_size: pageSize }, options),
  );
}

export async function resolvePlatformDoctorListingClaimDispute(id, decision, reason) {
  if (!['approved', 'rejected'].includes(decision)) {
    throw new Error('Unsupported doctor listing claim resolution.');
  }
  const { data } = await api.post(
    `/platform/doctors/listing-claims/disputes/${id}/resolve/`,
    { decision, reason },
  );
  return data;
}

export async function listPlatformAffiliationEndingDisputes(params = {}, options = {}) {
  const { data } = await api.get('/platform/doctors/affiliation-ending-disputes/', { params, ...options });
  const results = getResults(data);
  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    previous: data?.previous || null,
    results,
  };
}

export async function listAllPlatformAffiliationEndingDisputes(options = {}) {
  return fetchAllPages(
    (page, pageSize) => listPlatformAffiliationEndingDisputes({ page, page_size: pageSize }, options),
  );
}

export async function resolvePlatformAffiliationEndingDispute(id, action, reason) {
  if (!['end', 'maintain'].includes(action)) {
    throw new Error('Unsupported affiliation ending resolution.');
  }
  const { data } = await api.post(
    `/platform/doctors/affiliation-ending-disputes/${id}/resolve/`,
    { action, reason },
  );
  return data;
}
