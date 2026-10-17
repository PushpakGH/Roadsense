import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function newSecret(bytes = 32) { return randomBytes(bytes).toString('base64url'); }
export function digestSecret(value) { return createHash('sha256').update(String(value)).digest('hex'); }

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, KEY_LENGTH, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('hex')}$${Buffer.from(derived).toString('hex')}`;
}

export async function verifyPassword(password, encoded) {
  const [algorithm, n, r, p, saltHex, keyHex, extra] = String(encoded || '').split('$');
  if (algorithm !== 'scrypt' || extra || !/^\d+$/.test(n || '') || !/^\d+$/.test(r || '') || !/^\d+$/.test(p || '') || !/^[a-f\d]{32}$/i.test(saltHex || '') || !/^[a-f\d]{128}$/i.test(keyHex || '')) return false;
  if (Number(n) !== SCRYPT.N || Number(r) !== SCRYPT.r || Number(p) !== SCRYPT.p) return false;
  const actual = Buffer.from(await scrypt(password, Buffer.from(saltHex, 'hex'), KEY_LENGTH, SCRYPT));
  const expected = Buffer.from(keyHex, 'hex');
  return timingSafeEqual(actual, expected);
}

export function parseCookies(header = '') {
  return Object.fromEntries(String(header).split(';').map(part => part.trim()).filter(Boolean).map(part => {
    const index = part.indexOf('=');
    if (index < 0) return ['', ''];
    const key = part.slice(0, index).trim();
    try { return [key, decodeURIComponent(part.slice(index + 1))]; } catch { return [key, '']; }
  }).filter(([key]) => key));
}

export function originAllowed(origin, allowedOrigins) {
  if (!origin) return false;
  try { return allowedOrigins.includes(new URL(origin).origin); } catch { return false; }
}

export const ROLES = Object.freeze(['reporter', 'inspector', 'admin']);
export function canAccessRole(role, allowed) { return allowed.includes(role); }
export function workspaceFilter(workspaceId, filter = {}) { return workspaceId ? { ...filter, workspaceId } : filter; }
export function ownershipFilter(workspaceId, role, userId, filter = {}) {
  const scoped = workspaceFilter(workspaceId, filter);
  return workspaceId && role === 'reporter' ? { ...scoped, createdBy: userId } : scoped;
}
export function reporterMayUsePath(path) { return /^\/(?:auth\/logout|auth\/password|surveys(?:\/|$)|jobs\/|media\/|evidence\/)/.test(path); }
export function ownsRecord(user, record) {
  if (!user || !record || String(user.workspaceId) !== String(record.workspaceId)) return false;
  return user.role !== 'reporter' || String(user.id || user._id) === String(record.createdBy);
}
