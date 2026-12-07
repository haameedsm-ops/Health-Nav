import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  shouldAttemptSessionRestore,
  shouldShowSessionRestoreError,
} from './sessionRestore.js';

test('anonymous visitors do not attempt session restoration', () => {
  assert.equal(shouldAttemptSessionRestore('', false), false);
  assert.equal(shouldAttemptSessionRestore('theme=light', false), false);
});

test('a session cookie hint allows restoration for returning authenticated visitors', () => {
  assert.equal(
    shouldAttemptSessionRestore('theme=light; healthnav_csrf=csrf-value', false),
    true,
  );
});

test('a logged-out visitor does not restore from a stale CSRF cookie', () => {
  assert.equal(shouldAttemptSessionRestore('healthnav_csrf=csrf-value', true), false);
});

test('an empty CSRF cookie does not trigger restoration', () => {
  assert.equal(shouldAttemptSessionRestore('healthnav_csrf=', false), false);
});

test('an expired or invalid session is handled as signed out without a restore error', () => {
  assert.equal(shouldShowSessionRestoreError({ response: { status: 401 } }), false);
});

test('non-authentication restore failures remain visible', () => {
  assert.equal(shouldShowSessionRestoreError({ response: { status: 403 } }), true);
  assert.equal(shouldShowSessionRestoreError({ response: { status: 500 } }), true);
  assert.equal(shouldShowSessionRestoreError(new Error('Network unavailable')), true);
});
