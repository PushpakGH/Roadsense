import { hashPassword } from '../../auth.js';

/**
 * Provision an officer user (idempotent).
 * @param {object} models - {User, ...}
 * @param {object} opts - {email, displayName, password?, phone?}
 * @returns {Promise<{user, created: boolean}>}
 * @throws {Error} if email is taken by a resident
 */
export async function provisionOfficer(models, { email, displayName, password, phone = null }) {
  const normalizedEmail = email.toLowerCase().trim();

  // Check if user exists
  const existing = await models.User.findOne({ email: normalizedEmail });

  if (existing) {
    if (existing.role === 'resident') {
      throw new Error('Cannot promote resident to officer.');
    }
    // Officer already exists: update displayName and active=true, password if supplied
    if (password) {
      existing.passwordHash = await hashPassword(password);
    }
    existing.displayName = displayName;
    existing.active = true;
    if (phone !== undefined) {
      existing.phone = phone;
    }
    await existing.save();
    return { user: existing, created: false };
  }

  // Create new officer
  const passwordHash = await hashPassword(password);
  const user = await models.User.create({
    email: normalizedEmail,
    displayName,
    phone,
    passwordHash,
    role: 'officer',
    active: true
  });

  return { user, created: true };
}
