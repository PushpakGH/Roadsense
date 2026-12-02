/**
 * CivicFix text screening: redact contact information and reporter's own details.
 * - Emails: example@domain.com
 * - Phone-like: >=8 digits, allowing spaces, dashes, dots, parens, +
 * - Reporter's own email/phone
 */

/**
 * Detect if text looks like a contact (for search filtering).
 * @param {string} q
 * @returns {boolean}
 */
export function looksLikeContact(q) {
  if (!q || typeof q !== 'string') return false;
  // Email pattern: word.word@domain.extension
  if (/[a-z0-9_.+-]+@[a-z0-9-.]+\.[a-z]{2,}/i.test(q)) return true;
  // Phone-like: >=8 digits (allowing spaces/dashes/dots/parens/+)
  const digitsOnly = q.replace(/\D/g, '');
  if (digitsOnly.length >= 8) return true;
  return false;
}

/**
 * Redact contact info from text.
 * @param {string} text - raw user text
 * @param {{reporter?: {email?: string, phone?: string}}} context
 * @returns {{text: string, redacted: boolean}}
 */
export function screenText(text, { reporter = {} } = {}) {
  if (!text || typeof text !== 'string') {
    return { text: '', redacted: false };
  }

  let screened = text;
  let redacted = false;

  // Redact emails
  const emailPattern = /[a-z0-9_.+-]+@[a-z0-9-.]+\.[a-z]{2,}/gi;
  if (emailPattern.test(screened)) {
    screened = screened.replace(emailPattern, '[contact removed]');
    redacted = true;
  }

  // Redact phone-like patterns (>=8 digits with spaces/dashes/dots/parens/+)
  // Look for sequences of digits (allowing formatting chars) that total >=8 digits
  const phonePattern = /(?:\+?[\d\s\-\.\(\)]{7,})\d/g;
  const matches = screened.match(phonePattern);
  if (matches) {
    for (const match of matches) {
      const digitsOnly = match.replace(/\D/g, '');
      if (digitsOnly.length >= 8) {
        screened = screened.replace(match, '[contact removed]');
        redacted = true;
      }
    }
  }

  // Redact reporter's own email
  if (reporter?.email) {
    const emailRegex = new RegExp(`\\b${reporter.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    if (emailRegex.test(screened)) {
      screened = screened.replace(emailRegex, '[contact removed]');
      redacted = true;
    }
  }

  // Redact reporter's own phone
  if (reporter?.phone) {
    const phoneDigits = reporter.phone.replace(/\D/g, '');
    if (phoneDigits.length >= 8) {
      // Create pattern that matches the phone with various formatting
      const phoneRegex = new RegExp(`\\b${reporter.phone.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
      if (phoneRegex.test(screened)) {
        screened = screened.replace(phoneRegex, '[contact removed]');
        redacted = true;
      }
      // Also match the digits-only version
      const digitsRegex = new RegExp(phoneDigits);
      if (digitsRegex.test(screened)) {
        screened = screened.replace(digitsRegex, '[contact removed]');
        redacted = true;
      }
    }
  }

  return { text: screened, redacted };
}
