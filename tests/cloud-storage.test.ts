import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { block, defaultSettings, defaultTitlePage } from '@/features/screenplay/model';
const transport = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock('@/lib/supabase-client', () => ({ supabase: () => createClient('https://example.supabase.co', 'test-service-key', { auth: { persistSession: false }, global: { fetch: transport.fetch } }) }));
import { createScreenplay, getScreenplay, saveScreenplay, duplicateScreenplay, listScreenplays, reserveLogin } from '@/lib/supabase-storage';

const row = () => ({ id: crypto.randomUUID(), title: 'Cloud story', document: { type: 'doc' as const, content: [block('sceneHeading', 'EXT. ఊరు - DAY')] }, title_page: defaultTitlePage('Cloud story'), settings: defaultSettings, revision: 4, schema_version: 1, scene_count: 1, page_count: null, created_at: '2026-12-03T00:00:00Z', updated_at: '2026-12-03T00:00:00Z' });
function respond(value: unknown, status = 200) { transport.fetch.mockResolvedValueOnce(new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })); }
beforeEach(() => transport.fetch.mockReset());
describe('Supabase adapter through the real SDK transport', () => {
  it('sends an atomic revision predicate and maps database timestamps', async () => {
    const original = row(); respond(original); respond({ ...original, revision: 5, updated_at: '2026-12-03T01:00:00Z', title: 'Renamed', title_page: defaultTitlePage('Renamed') });
    expect(await saveScreenplay(original.id, { baseRevision: 4, title: 'Renamed' })).toMatchObject({ revision: 5, updatedAt: '2026-12-03T01:00:00Z', titlePage: { title: 'Renamed' } });
    const [url, options] = transport.fetch.mock.calls[1];
    expect(new URL(url).searchParams.get('revision')).toBe('eq.4');
    expect(new URL(url).searchParams.get('deleted_at')).toBe('is.null');
    expect(options.method).toBe('PATCH');
    expect(JSON.parse(options.body)).toMatchObject({ revision: 5, title: 'Renamed' });
  });
  it('reports races as conflicts and distinguishes deletion without retrying writes', async () => {
    const original = row(); respond(original); respond([]); respond({ ...original, revision: 5 });
    expect(await saveScreenplay(original.id, { baseRevision: 4, title: 'Losing writer' })).toBe('conflict');
    expect(transport.fetch).toHaveBeenCalledTimes(3);
    transport.fetch.mockReset(); respond(original); respond([]); respond(null);
    expect(await saveScreenplay(original.id, { baseRevision: 4, title: 'Deleted' })).toBe('missing');
  });
  it('rejects stale saves without sending a mutation and never treats outages as empty data', async () => {
    const original = row(); respond(original);
    expect(await saveScreenplay(original.id, { baseRevision: 0, title: 'Old' })).toBe('conflict');
    expect(transport.fetch).toHaveBeenCalledTimes(1);
    respond({ message: 'database unavailable' }, 503);
    await expect(getScreenplay(original.id)).rejects.toThrow('Cloud storage request failed');
  });
  it('creates JSON documents, duplicates with fresh IDs and lists metadata only', async () => {
    const original = row(); respond(original);
    await createScreenplay({ title: original.title, document: original.document });
    expect(JSON.parse(transport.fetch.mock.calls[0][1].body)).toMatchObject({ scene_count: 1, title_page: { title: original.title }, document: original.document });
    respond(original); respond({ ...original, id: crypto.randomUUID(), revision: 0 });
    await duplicateScreenplay(original.id);
    const copy = JSON.parse(transport.fetch.mock.calls[2][1].body);
    expect(copy.document.content[0].attrs.id).not.toBe(original.document.content[0].attrs.id);
    respond([original]); expect(await listScreenplays('%', 'title', 100)).toHaveLength(1);
    const listUrl = new URL(transport.fetch.mock.calls[3][0]);
    expect(listUrl.searchParams.get('select')).not.toContain('document');
    expect(listUrl.searchParams.get('title')).toBe('ilike.%\\%%');
    expect(listUrl.searchParams.get('offset')).toBe('100');
  });
  it('fails closed on malformed rate limit responses', async () => {
    respond({ allowed: true });
    await expect(reserveLogin('a'.repeat(64))).rejects.toThrow();
  });
});
