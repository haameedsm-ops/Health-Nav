
const MAX_AUTOMATIC_PAGES = 100;

export async function fetchAllPages(fetchPage, pageSize = 100) {
  if (typeof fetchPage !== 'function') {
    throw new Error('A valid page-fetching function is required.');
  }

  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new Error('Page size must be between 1 and 100.');
  }

  const results = [];
  let count = 0;
  let page = 1;
  let hasNext = true;

  while (hasNext && page <= MAX_AUTOMATIC_PAGES) {
    const response = await fetchPage(page, pageSize);

    if (!response || !Array.isArray(response.results)) {
      throw new Error('The server returned an invalid paginated response.');
    }

    results.push(...response.results);
    count = response.count ?? results.length;
    hasNext = Boolean(response.next);
    page += 1;
  }

  if (hasNext) {
    throw new Error(
      `This result set exceeds ${MAX_AUTOMATIC_PAGES} pages. Narrow the filters and try again.`
    );
  }

  return { count, results };
}
