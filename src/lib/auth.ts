import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import { scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(scryptCallback);
export const cookieName = 'pitch-raatalu-session';
function secret() {
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) throw new Error('Run the local setup script or configure SESSION_SECRET.');
  return new TextEncoder().encode(process.env.SESSION_SECRET);
}
export async function verifyPassword(password: string) {
  const [algorithm, salt, hash] = (process.env.WORKSPACE_PASSWORD_HASH ?? '').split(':');
  if (algorithm !== 'scrypt' || !salt || !hash || hash.length !== 128) throw new Error('WORKSPACE_PASSWORD_HASH is not configured.');
  const actual = await scrypt(password, salt, 64) as Buffer;
  return timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}
export async function issueSession() {
  return new SignJWT({ version: process.env.SESSION_VERSION ?? '1' }).setProtectedHeader({ alg: 'HS256' }).setSubject('workspace').setIssuedAt().setExpirationTime('7d').sign(secret());
}
export async function isAuthenticated() {
  const token = (await cookies()).get(cookieName)?.value; if (!token) return false;
  try { const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] }); return payload.sub === 'workspace' && payload.version === (process.env.SESSION_VERSION ?? '1'); } catch { return false; }
}
