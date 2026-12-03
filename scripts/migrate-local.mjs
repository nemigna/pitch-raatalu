// Run with Node 22's --experimental-strip-types to reuse the canonical schema.
// Dry-run by default. One INSERT preserves IDs/revisions and never overwrites rows.
import Database from 'better-sqlite3';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { documentSchema, titlePageSchema, settingsSchema } from '../src/features/screenplay/model.ts';
import { supabaseConfig } from '../src/lib/storage-config.ts';
import path from 'node:path';
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const file = args.find(a => !a.startsWith('--')) || '.local/screenplays.sqlite';
const rowSchema = z.object({
  id: z.uuid(), title: z.string().trim().min(1).max(250), document: documentSchema,
  title_page: titlePageSchema, settings: settingsSchema, schema_version: z.literal(1),
  revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), scene_count: z.number().int().nonnegative(),
  page_count: z.number().int().min(1).max(10000).nullable(),
  created_at: z.iso.datetime({ offset: true }), updated_at: z.iso.datetime({ offset: true }), deleted_at: z.iso.datetime({ offset: true }).nullable(),
}).strict();
try {
  const db = new Database(path.resolve(file), { readonly: true, fileMustExist: true });
  let rows;
  try {
    rows = db.transaction(() => db.prepare('SELECT * FROM screenplays ORDER BY id').all())().map(r => rowSchema.parse({
      ...r, document: JSON.parse(r.document), title_page: JSON.parse(r.title_page), settings: JSON.parse(r.settings), schema_version: 1,
    }));
  } finally { db.close(); }
  console.log(`Validated ${rows.length} screenplays (${rows.filter(r => r.deleted_at).length} in trash). Source is unchanged.`);
  if (!apply) { console.log('Dry run only. To import, provide a cloud environment file, --apply and --project-ref=YOUR_SUPABASE_PROJECT_REF.'); process.exit(0); }
  const { url, key } = supabaseConfig();
  const ref = args.find(a => a.startsWith('--project-ref='))?.slice('--project-ref='.length);
  if (!ref || new URL(url).hostname !== `${ref}.supabase.co`) throw new Error('Project confirmation does not match SUPABASE_URL.');
  if (Buffer.byteLength(JSON.stringify(rows)) > 5 * 1024 * 1024) throw new Error('Import exceeds this helper’s 5 MiB transaction limit. Use a PostgreSQL import for larger workspaces.');
  if (!rows.length) { console.log('Nothing to import.'); process.exit(0); }
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, db: { retry: false } });
  const { error } = await client.from('screenplays').insert(rows);
  if (error) throw new Error(error.code === '23505' ? 'At least one ID already exists. Nothing was imported; existing rows were not overwritten.' : 'Import failed or the response was lost. Inspect destination IDs before retrying.');
  console.log(`Imported ${rows.length} screenplays in one transaction. IDs, revisions, metadata and trash retained.`);
} catch (error) {
  // Validation errors may include screenplay text, so print only a safe summary.
  console.error(error instanceof z.ZodError ? 'Source validation failed; no cloud writes were made.' : error instanceof Error && !('code' in error) ? error.message : 'Cannot read local database.');
  process.exitCode = 1;
}
