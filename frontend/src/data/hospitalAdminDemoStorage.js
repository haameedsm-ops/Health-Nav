export function readDemoRecords(storageKey, fallbackRecords, validateRecord) {
  try {
    const storedRecords = window.localStorage.getItem(storageKey);
    if (!storedRecords) return { records: fallbackRecords, error: '' };

    const parsedRecords = JSON.parse(storedRecords);
    if (!Array.isArray(parsedRecords) || !parsedRecords.every(validateRecord)) {
      return {
        records: fallbackRecords,
        error: 'Saved demo data could not be read. The original demo records are shown.',
      };
    }

    return { records: parsedRecords, error: '' };
  } catch {
    return {
      records: fallbackRecords,
      error: 'Browser storage is unavailable. Changes may not persist.',
    };
  }
}

export function saveDemoRecords(storageKey, eventName, records) {
  window.localStorage.setItem(storageKey, JSON.stringify(records));
  window.dispatchEvent(new CustomEvent(eventName, { detail: records }));
}

export function createDemoId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function isValidDemoRecord(record) {
  return (
    record !== null &&
    typeof record === 'object' &&
    typeof record.id === 'string' &&
    typeof record.name === 'string' &&
    typeof record.active === 'boolean'
  );
}
