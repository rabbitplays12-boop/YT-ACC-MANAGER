import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGoogleApiErrorPayload } from './youtubeErrors';

test('maps accessNotConfigured / SERVICE_DISABLED with console enable link', () => {
  const parsed = parseGoogleApiErrorPayload(403, {
    error: {
      code: 403,
      message: 'YouTube Data API v3 has not been used in project 699734614790 before or it is disabled.',
      errors: [{ reason: 'accessNotConfigured' }],
    },
  });
  assert.equal(parsed.code, 'ACCESS_NOT_CONFIGURED');
  assert.equal(parsed.status, 403);
  assert.match(parsed.message, /not enabled/i);
  assert.ok(parsed.helpUrl?.includes('youtube.googleapis.com'));
});

test('maps quotaExceeded cleanly', () => {
  const parsed = parseGoogleApiErrorPayload(403, {
    error: {
      code: 403,
      message: 'The request cannot be completed because you have exceeded your quota.',
      errors: [{ reason: 'quotaExceeded' }],
    },
  });
  assert.equal(parsed.code, 'QUOTA_EXCEEDED');
  assert.match(parsed.message, /quota/i);
});

test('maps insufficientPermissions cleanly', () => {
  const parsed = parseGoogleApiErrorPayload(403, {
    error: {
      code: 403,
      message: 'Insufficient Permission',
      errors: [{ reason: 'insufficientPermissions' }],
    },
  });
  assert.equal(parsed.code, 'INSUFFICIENT_PERMISSIONS');
  assert.match(parsed.message, /Insufficient Permission/);
});

test('maps generic 403 forbidden / ACCESS_DENIED preserving real Google message', () => {
  const parsed = parseGoogleApiErrorPayload(403, {
    error: {
      code: 403,
      message: 'Permission denied on the service.',
      errors: [{ reason: 'forbidden' }],
      details: [{ reason: 'ACCESS_DENIED' }],
    },
  });
  assert.equal(parsed.code, 'FORBIDDEN');
  assert.equal(parsed.reason, 'forbidden');
  assert.match(parsed.message, /Permission denied on the service\./);
});

test('maps 401 to TOKEN_EXPIRED', () => {
  const parsed = parseGoogleApiErrorPayload(401, {
    error: {
      code: 401,
      message: 'Invalid Credentials',
      errors: [{ reason: 'authError' }],
    },
  });
  assert.equal(parsed.code, 'TOKEN_EXPIRED');
  assert.equal(parsed.status, 401);
});
