import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCompactNumber, formatIsoDuration, getInitials } from './formatters';

test('formatCompactNumber formats counts cleanly', () => {
  assert.equal(formatCompactNumber(0), '0');
  assert.equal(formatCompactNumber(842), '842');
  assert.equal(formatCompactNumber(1_500), '1.5K');
  assert.equal(formatCompactNumber(2_000_000), '2M');
  assert.equal(formatCompactNumber(1_250_000_000), '1.3B');
});

test('formatIsoDuration converts ISO-8601 durations', () => {
  assert.equal(formatIsoDuration('PT45S'), '0:45');
  assert.equal(formatIsoDuration('PT4M9S'), '4:09');
  assert.equal(formatIsoDuration('PT1H5M2S'), '1:05:02');
  assert.equal(formatIsoDuration(undefined), '');
});

test('getInitials returns 2-letter uppercase initials', () => {
  assert.equal(getInitials('Alex Rivera'), 'AR');
  assert.equal(getInitials('Studio'), 'ST');
  assert.equal(getInitials(''), 'YT');
});
