/**
 * CivicFix screening unit tests (no DB)
 */
import test from 'node:test';
import assert from 'node:assert';
import { screenText, looksLikeContact } from '../../src/civicfix/reports/screening.js';

test('screenText - redacts emails', () => {
  const result = screenText('Contact me at test@example.com for details', {});
  assert.match(result.text, /\[contact removed\]/);
  assert.equal(result.redacted, true);
});

test('screenText - redacts phone with spaces', () => {
  const result = screenText('Call +91 98765 43210 for help', {});
  assert.match(result.text, /\[contact removed\]/);
  assert.equal(result.redacted, true);
});

test('screenText - redacts phone with dashes', () => {
  const result = screenText('Call 98765-43210 for help', {});
  assert.match(result.text, /\[contact removed\]/);
  assert.equal(result.redacted, true);
});

test('screenText - redacts phone with parens', () => {
  const result = screenText('Contact (022) 2345 6789', {});
  assert.match(result.text, /\[contact removed\]/);
  assert.equal(result.redacted, true);
});

test('screenText - does not redact small numbers in normal text', () => {
  const result = screenText('pothole near house 42, 3 ft wide', {});
  assert.equal(result.text, 'pothole near house 42, 3 ft wide');
  assert.equal(result.redacted, false);
});

test('screenText - redacts reporter own email', () => {
  const result = screenText('I reported from myemail@test.com', {
    reporter: { email: 'myemail@test.com' }
  });
  assert.match(result.text, /\[contact removed\]/);
  assert.equal(result.redacted, true);
});

test('screenText - redacts reporter own phone', () => {
  const result = screenText('My phone is 9876543210', {
    reporter: { phone: '9876543210' }
  });
  assert.match(result.text, /\[contact removed\]/);
  assert.equal(result.redacted, true);
});

test('screenText - handles empty text', () => {
  const result = screenText('', {});
  assert.equal(result.text, '');
  assert.equal(result.redacted, false);
});

test('looksLikeContact - detects emails', () => {
  assert.equal(looksLikeContact('test@example.com'), true);
  assert.equal(looksLikeContact('user.name@domain.co.uk'), true);
});

test('looksLikeContact - detects phone numbers', () => {
  assert.equal(looksLikeContact('9876543210'), true);
  assert.equal(looksLikeContact('+91 98765 43210'), true);
  assert.equal(looksLikeContact('(022) 2345 6789'), true);
});

test('looksLikeContact - rejects short numbers', () => {
  assert.equal(looksLikeContact('123456'), false);
  assert.equal(looksLikeContact('123'), false);
});

test('looksLikeContact - rejects non-contact text', () => {
  assert.equal(looksLikeContact('pothole near house 42'), false);
  assert.equal(looksLikeContact(''), false);
  assert.equal(looksLikeContact(null), false);
});
