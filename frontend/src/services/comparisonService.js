import api from './api';

function getResults(data) {
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.results) ? data.results : [];
}

export async function listPriceComparisons(type, params = {}, options = {}) {
  const resource = type === 'diagnostics' ? 'diagnostics' : 'services';
  const { data } = await api.get(`/public/compare/${resource}/`, { params, ...options });
  const results = getResults(data);

  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    previous: data?.previous || null,
    results,
  };
}
