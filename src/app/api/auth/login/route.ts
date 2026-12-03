import { z } from 'zod';
import { endpoint, checkOrigin, readBody, json, ApiError } from '@/lib/api';
import { issueSession, verifyPassword, cookieName } from '@/lib/auth';
import { reserveLogin, releaseLogin } from '@/lib/storage';
import { loginKey } from '@/lib/login-key';
import { configuredOrigin } from '@/lib/storage-config';
export const runtime = 'nodejs';
export const POST = endpoint(async request => {
  checkOrigin(request);
  const { password } = await readBody(request, z.object({ password: z.string().min(1).max(512) }).strict());
  const key = loginKey(request), reservation = await reserveLogin(key);
  if (!reservation.allowed) throw new ApiError(429, 'Too many attempts. Please try again in 15 minutes.');
  if (!await verifyPassword(password)) throw new ApiError(401, 'That password is not correct.');
  await releaseLogin(key, reservation.windowStart);
  const response = json({ ok: true });
  response.cookies.set(cookieName, await issueSession(), { httpOnly: true, sameSite: 'lax', secure: !!configuredOrigin() || new URL(request.url).protocol === 'https:', path: '/', maxAge: 7 * 86400 });
  return response;
});
