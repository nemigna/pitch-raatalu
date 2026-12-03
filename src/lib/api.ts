import { NextResponse } from 'next/server';
import { isAuthenticated } from './auth';
import { ZodError, type ZodType } from 'zod';
import { configuredOrigin } from './storage-config';
export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
export const json = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
export async function authorize(request: Request) {
  if (!await isAuthenticated()) throw new ApiError(401, 'Your session has expired. Sign in to continue saving.');
  if (!['GET','HEAD'].includes(request.method)) checkOrigin(request);
}
export function checkOrigin(request: Request) {
  const origin = request.headers.get('origin');
  // Next may normalize the request URL to localhost even when the browser uses 127.0.0.1.
  // Compare the browser origin with the actual Host header, never a forwarded host.
  const host = request.headers.get('host') ?? new URL(request.url).host;
  const expected = configuredOrigin() ?? `${new URL(request.url).protocol}//${host}`;
  if (!origin || origin !== expected) throw new ApiError(403, 'Request origin is not allowed.');
}
export async function readBody<T>(request: Request, schema: ZodType<T>): Promise<T> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new ApiError(415, 'Expected JSON.');
  const limit = 2 * 1024 * 1024;
  if (Number(request.headers.get('content-length') || 0) > limit) throw new ApiError(413, 'The screenplay exceeds the 2 MiB save limit.');
  const reader = request.body?.getReader(); if (!reader) throw new ApiError(400, 'Missing request body.');
  let size = 0, body = ''; const decoder = new TextDecoder();
  while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > limit) { await reader.cancel(); throw new ApiError(413, 'The screenplay exceeds the 2 MiB save limit.'); } body += decoder.decode(value, { stream: true }); }
  body += decoder.decode();
  try { return schema.parse(JSON.parse(body)); } catch (e) { if (e instanceof ZodError) throw e; throw new ApiError(400, 'Invalid JSON.'); }
}
export function endpoint(fn: (request: Request) => Promise<Response>) {
  return async (request: Request) => { try { return await fn(request); } catch (e) {
    if (e instanceof ApiError) return json({ error: e.message }, e.status);
    if (e instanceof ZodError) return json({ error: 'Invalid screenplay data.', issues: e.issues.map(i => ({ path: i.path, message: i.message })) }, 400);
    console.error('API failure:', e instanceof Error ? e.name : 'unknown');
    return json({ error: 'The server could not complete the request. Your local recovery copy is retained.' }, 500);
  } };
}
