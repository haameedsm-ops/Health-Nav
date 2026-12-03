import api from './api';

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

export async function downloadPlatformDoctorVerificationDocument(doctorId, documentId, options = {}) {
  const response = await api.get(
    `/platform/doctors/registrations/${doctorId}/documents/${documentId}/`,
    { ...options, responseType: 'blob' },
  );
  return response.data;
}
