import { z } from 'zod';
import { endpoint, authorize, json, readBody, ApiError } from '@/lib/api';
import { getScreenplay, saveScreenplay, deleteScreenplay } from '@/lib/storage';
import { saveSchema } from '@/features/screenplay/model';
export const runtime = 'nodejs';
const idFrom = (r: Request) => new URL(r.url).pathname.split('/').at(-1)!;
export const GET = endpoint(async request => { await authorize(request); const script = await getScreenplay(idFrom(request)); if (!script) throw new ApiError(404, 'Screenplay not found.'); return json(script); });
export const PATCH = endpoint(async request => {
  await authorize(request); const result = await saveScreenplay(idFrom(request), await readBody(request, saveSchema));
  if (result === 'missing') throw new ApiError(404, 'This screenplay was deleted. Save your local work as a copy.');
  if (result === 'conflict') throw new ApiError(409, 'A newer version exists. Your local work is safe.');
  return json({ revision: result.revision, updatedAt: result.updatedAt });
});
export const DELETE = endpoint(async request => {
  await authorize(request); const id = idFrom(request), { baseRevision } = await readBody(request, z.object({ baseRevision: z.number().int().nonnegative() }).strict());
  if (!(await getScreenplay(id))) throw new ApiError(404, 'Screenplay not found.');
  if (!(await deleteScreenplay(id, baseRevision))) throw new ApiError(409, 'This screenplay changed. Refresh before deleting.');
  return json({ ok: true });
});
