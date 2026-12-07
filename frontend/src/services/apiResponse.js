export class InvalidApiResponseError extends Error {
  constructor(resource) {
    super(`HealthNav returned an invalid ${resource} response.`);
    this.name = 'InvalidApiResponseError';
  }
}

export function readPaginatedResponse(data, resource) {
  const validEnvelope = data
    && typeof data === 'object'
    && !Array.isArray(data)
    && Number.isInteger(data.count)
    && data.count >= 0
    && Array.isArray(data.results)
    && (data.next === null || typeof data.next === 'string')
    && (data.previous === null || typeof data.previous === 'string');
  if (!validEnvelope || data.results.some(
    (item) => !item || typeof item !== 'object' || Array.isArray(item),
  )) {
    throw new InvalidApiResponseError(resource);
  }
  return {
    count: data.count,
    next: data.next,
    previous: data.previous,
    results: data.results,
  };
}
