import api from './api';

export const PLATFORM_HOSPITALS_CHANGED_EVENT = 'healthnav:platform-hospitals-changed';

function getResults(data) {
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.results) ? data.results : [];
}

export async function listPlatformHospitals(params = {}, options = {}) {
  const { data } = await api.get('/platform/hospitals/applications/', { params, ...options });
  const results = getResults(data);

  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    previous: data?.previous || null,
    results,
  };
}

export async function getPlatformHospital(id, options = {}) {
  const { data } = await api.get(`/platform/hospitals/applications/${id}/`, options);
  return data;
}

export async function changePlatformHospitalStatus(id, action, reason = '') {
  const routes = {
    begin_review: `/platform/hospitals/applications/${id}/begin-review/`,
    request_information: `/platform/hospitals/applications/${id}/request-information/`,
    approve: `/platform/hospitals/applications/${id}/approve/`,
    reject: `/platform/hospitals/applications/${id}/reject/`,
    suspend: `/platform/hospitals/${id}/suspend/`,
    reinstate: `/platform/hospitals/${id}/reinstate/`,
  };
  const endpoint = routes[action];
  if (!endpoint) throw new Error(`Unsupported hospital status action: ${action}`);
  const { data } = await api.post(endpoint, reason ? { reason } : {});
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PLATFORM_HOSPITALS_CHANGED_EVENT));
  }
  if (data.activation_email_sent === false) {
    return { ...data.hospital, activation_email_sent: false };
  }
  return data.hospital;
}

export async function resendPlatformHospitalActivation(hospitalId, adminId) {
  const { data } = await api.post(
    `/platform/hospitals/applications/${hospitalId}/administrators/${adminId}/activation/resend/`,
  );
  return data;
}

export async function downloadPlatformHospitalDocument(hospitalId, documentId, options = {}) {
  const response = await api.get(
    `/platform/hospitals/applications/${hospitalId}/documents/${documentId}/`,
    { ...options, responseType: 'blob' },
  );
  return response.data;
}
