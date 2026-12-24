import 'server-only';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { supabase } from './supabase-client';
import { blankDocument, defaultSettings, defaultTitlePage, documentSchema, titlePageSchema, settingsSchema, indexes, type Screenplay, type ScreenplayMeta, type createSchema, type saveSchema } from '@/features/screenplay/model';

const columns = 'id,title,revision,scene_count,page_count,created_at,updated_at';
const metaSchema = z.object({ id: z.uuid(), title: z.string(), revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), scene_count: z.number().int(), page_count: z.number().nullable(), created_at: z.string(), updated_at: z.string() });
const rowSchema = metaSchema.extend({ schema_version: z.literal(1), document: documentSchema, title_page: titlePageSchema, settings: settingsSchema });
function meta(value: unknown): ScreenplayMeta {
  const r = metaSchema.parse(value);
  return { id: r.id, title: r.title, revision: r.revision, sceneCount: r.scene_count, pageCount: r.page_count, createdAt: r.created_at, updatedAt: r.updated_at };
}
function full(value: unknown): Screenplay {
  const r = rowSchema.parse(value);
  return { ...meta(r), document: r.document, titlePage: r.title_page, settings: r.settings };
}
function check(error: unknown) { if (error) throw new Error('Cloud storage request failed.'); }
export async function listScreenplays(query = '', sort = 'modified', offset = 0, limit = 100) {
  const order = sort === 'title' ? 'title' : sort === 'created' ? 'created_at' : 'updated_at';
  const { data, error } = await supabase().from('screenplays').select(columns).is('deleted_at', null)
    .ilike('title', `%${query.replace(/[\\%_]/g, '\\$&')}%`).order(order, { ascending: sort === 'title' }).order('id')
    .range(offset, offset + limit - 1);
  check(error); return (data ?? []).map(meta);
}
export async function getScreenplay(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const { data, error } = await supabase().from('screenplays').select('*').eq('id', id).is('deleted_at', null).maybeSingle();
  check(error); return data ? full(data) : null;
}
export async function createScreenplay(input: z.infer<typeof createSchema>) {
  const document = input.document ?? blankDocument();
  const { data, error } = await supabase().from('screenplays').insert({
    title: input.title, document, title_page: { ...(input.titlePage ?? defaultTitlePage(input.title)), title: input.title },
    settings: input.settings ?? defaultSettings, scene_count: indexes(document).scenes.length,
  }).select('*').single();
  check(error); return full(data);
}
export async function saveScreenplay(id: string, input: z.infer<typeof saveSchema>): Promise<Screenplay | 'missing' | 'conflict'> {
  const current = await getScreenplay(id);
  if (!current) return 'missing';
  if (current.revision !== input.baseRevision) return 'conflict';
  const document = input.document ?? current.document;
  const title = input.title ?? input.titlePage?.title.trim() ?? current.title;
  const { data, error } = await supabase().from('screenplays').update({
    title: title || current.title, document, title_page: { ...(input.titlePage ?? current.titlePage), title: title || current.title },
    settings: input.settings ?? current.settings, revision: input.baseRevision + 1,
    scene_count: indexes(document).scenes.length, page_count: input.pageCount === undefined ? current.pageCount : input.pageCount,
  }).eq('id', id).eq('revision', input.baseRevision).is('deleted_at', null).select('*').maybeSingle();
  check(error);
  if (data) return full(data);
  return await getScreenplay(id) ? 'conflict' : 'missing';
}
export async function deleteScreenplay(id: string, revision: number) {
  const { data, error } = await supabase().from('screenplays').update({ deleted_at: new Date().toISOString(), revision: revision + 1 })
    .eq('id', id).eq('revision', revision).is('deleted_at', null).select('id').maybeSingle();
  check(error); return !!data;
}
export async function duplicateScreenplay(id: string) {
  const script = await getScreenplay(id); if (!script) return null;
  return createScreenplay({ title: `${script.title.slice(0, 243)} (copy)`, document: { ...script.document, content: script.document.content.map(b => ({ ...b, attrs: { id: randomUUID() } })) }, titlePage: script.titlePage, settings: script.settings });
}
export async function reserveLogin(key: string) {
  const { data, error } = await supabase().rpc('reserve_workspace_login', { p_key: key });
  check(error);
  return z.object({ allowed: z.boolean(), windowStart: z.string() }).parse(data);
}
export async function releaseLogin(key: string, windowStart: string) {
  const { error } = await supabase().rpc('release_workspace_login', { p_key: key, p_window_start: windowStart });
  check(error);
}

export async function getBoard(id:string) {
  const {data,error}=await supabase().from('screenplays').select('id,production_boards(revision,cards)')
    .eq('id',id).is('deleted_at',null).maybeSingle();
  check(error);
  if(!data) return;
  const value=data.production_boards;
  return (Array.isArray(value)?value[0]:value)??{revision:0,cards:[]};
}
export async function saveBoard(id:string,{revision,cards}:import('@/features/production/model').Board) {
  const {data,error}=await supabase().rpc('save_production_board',{script:id,expected:revision,items:cards});
  check(error);
  return z.int().parse(data);
}
