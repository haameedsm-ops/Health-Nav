import { test } from 'vitest';
import assert from 'node:assert/strict';
import { InvalidApiResponseError, readPaginatedResponse } from './apiResponse.js';
import { fetchAllPages } from './paginatedResults.js';

test('hospital admin paginated responses preserve count and results', () => {
  const response = readPaginatedResponse({
    count: 2,
    next: null,
    previous: null,
    results: [{ id: 1 }, { id: 2 }],
  }, 'hospital doctor invitations');

  assert.equal(response.count, 2);
  assert.deepEqual(response.results.map(({ id }) => id), [1, 2]);
});

test('malformed hospital admin pagination is rejected instead of appearing empty', () => {
  assert.throws(
    () => readPaginatedResponse({ detail: 'unexpected response' }, 'hospital doctors'),
    InvalidApiResponseError,
  );
});

test('hospital admin directory and invitation lists can consume every result page', async () => {
  const requestedPages = [];
  const result = await fetchAllPages(async (page, pageSize) => {
    requestedPages.push([page, pageSize]);
    return {
      count: 3,
      next: page < 3 ? `?page=${page + 1}` : null,
      previous: page > 1 ? `?page=${page - 1}` : null,
      results: [{ id: page }],
    };
  });

  assert.deepEqual(requestedPages, [[1, 100], [2, 100], [3, 100]]);
  assert.equal(result.count, 3);
  assert.deepEqual(result.results.map(({ id }) => id), [1, 2, 3]);
});
