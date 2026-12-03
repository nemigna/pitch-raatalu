import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
export function loginKey(request: Request, env: Record<string, string | undefined> = process.env) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) throw new Error('SESSION_SECRET is not configured.');
  // Vercel overwrites x-forwarded-for at its edge. Never trust it on the local server.
  const ip = env.VERCEL === '1' ? request.headers.get('x-forwarded-for')?.trim() : null;
  const identity = ip && isIP(ip) ? ip : 'local-or-unknown';
  return createHmac('sha256', env.SESSION_SECRET).update(identity).digest('hex');
}
