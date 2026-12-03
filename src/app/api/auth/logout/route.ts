import { endpoint, authorize, json } from '@/lib/api';
import { cookieName } from '@/lib/auth';
export const POST = endpoint(async request => { await authorize(request); const r = json({ ok: true }); r.cookies.set(cookieName, '', { path: '/', maxAge: 0 }); return r; });
