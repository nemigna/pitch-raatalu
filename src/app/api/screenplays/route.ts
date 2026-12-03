import { endpoint, authorize, json, readBody } from '@/lib/api';
import { createScreenplay, listScreenplays } from '@/lib/storage';
import { createSchema } from '@/features/screenplay/model';
export const runtime = 'nodejs';
export const GET = endpoint(async request => {
  await authorize(request); const p = new URL(request.url).searchParams;
  const offset = Math.min(1_000_000, Math.max(0, Math.floor(Number(p.get('offset')) || 0)));
  return json(await listScreenplays(p.get('q')?.slice(0,250) ?? '', p.get('sort') ?? 'modified', offset));
});
export const POST = endpoint(async request => { await authorize(request); return json(await createScreenplay(await readBody(request, createSchema)), 201); });
