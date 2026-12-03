import { endpoint, authorize, json, ApiError } from '@/lib/api';
import { duplicateScreenplay } from '@/lib/storage';
export const runtime = 'nodejs';
export const POST = endpoint(async request => { await authorize(request); const script = await duplicateScreenplay(new URL(request.url).pathname.split('/').at(-2)!); if (!script) throw new ApiError(404, 'Screenplay not found.'); return json(script, 201); });
