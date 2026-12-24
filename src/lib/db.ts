import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { blankDocument, block, defaultSettings, defaultTitlePage, indexes, type Screenplay, type ScreenplayMeta, type createSchema, type saveSchema } from '@/features/screenplay/model';
import { sampleDocument } from '@/features/screenplay/sample';
import type { z } from 'zod';

const globals = globalThis as unknown as { screenplayDb?: Database.Database };
export function db() {
  if (process.env.VERCEL) throw new Error('Local SQLite storage cannot run on Vercel. Configure a cloud storage adapter before deployment.');
  if (globals.screenplayDb) return globals.screenplayDb;
  const file = process.env.DATABASE_PATH || path.join(process.cwd(), '.local', 'screenplays.sqlite');
  mkdirSync(path.dirname(file), { recursive: true });
  const d = new Database(file); d.pragma('journal_mode = WAL'); d.pragma('busy_timeout = 5000');
  d.exec(`CREATE TABLE IF NOT EXISTS screenplays (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, document TEXT NOT NULL, title_page TEXT NOT NULL,
    settings TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0, scene_count INTEGER NOT NULL DEFAULT 0,
    page_count INTEGER, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  ); CREATE INDEX IF NOT EXISTS active_modified ON screenplays(updated_at DESC) WHERE deleted_at IS NULL;
  CREATE TABLE IF NOT EXISTS production_boards (screenplay_id TEXT PRIMARY KEY REFERENCES screenplays(id) ON DELETE CASCADE, revision INTEGER NOT NULL, cards TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS login_attempts (client_key TEXT PRIMARY KEY, failures INTEGER NOT NULL, window_start INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
  globals.screenplayDb = d;
  if (!d.prepare("SELECT value FROM app_meta WHERE key = 'seeded'").get()) {
    d.transaction(() => {
      createScreenplay({ title: 'Project Kattu', document: sampleDocument(), titlePage: { ...defaultTitlePage('Project Kattu'), draft: 'First draft' } });
      createScreenplay({ title: 'Godavari Express', document: { type: 'doc', content: [block('sceneHeading', 'EXT. RAJAHMUNDRY STATION - DAWN'), block('action', 'The Godavari Express waits beneath a pale morning sky. A whistle breaks the silence.')] } });
      createScreenplay({ title: 'Room No. 305', document: { type: 'doc', content: [block('sceneHeading', 'INT. HOTEL CORRIDOR - NIGHT'), block('action', 'At the end of the corridor, a single light shines beneath room 305.')] } });
      d.prepare("INSERT INTO app_meta VALUES ('seeded', '1')").run();
    })();
  }
  return d;
}
type Row = { id: string; title: string; document: string; title_page: string; settings: string; revision: number; scene_count: number; page_count: number | null; created_at: string; updated_at: string };
const meta = (r: Row): ScreenplayMeta => ({ id: r.id, title: r.title, revision: r.revision, sceneCount: r.scene_count, pageCount: r.page_count, createdAt: r.created_at, updatedAt: r.updated_at });
const full = (r: Row): Screenplay => ({ ...meta(r), document: JSON.parse(r.document), titlePage: JSON.parse(r.title_page), settings: JSON.parse(r.settings) });
export function listScreenplays(query = '', sort = 'modified', offset = 0, limit = 100) {
  const order = sort === 'title' ? 'title COLLATE NOCASE ASC' : sort === 'created' ? 'created_at DESC' : 'updated_at DESC';
  return (db().prepare(`SELECT id, title, revision, scene_count, page_count, created_at, updated_at FROM screenplays WHERE deleted_at IS NULL AND title LIKE ? ESCAPE '\\' ORDER BY ${order} LIMIT ? OFFSET ?`).all(`%${query.replace(/[\\%_]/g, '\\$&')}%`, limit, offset) as Row[]).map(meta);
}
export function getScreenplay(id: string) {
  const row = db().prepare('SELECT * FROM screenplays WHERE id = ? AND deleted_at IS NULL').get(id) as Row | undefined;
  return row ? full(row) : null;
}
export function createScreenplay(input: z.infer<typeof createSchema>) {
  const id = randomUUID(), now = new Date().toISOString(), document = input.document ?? blankDocument();
  const titlePage = { ...(input.titlePage ?? defaultTitlePage(input.title)), title: input.title };
  db().prepare('INSERT INTO screenplays (id,title,document,title_page,settings,scene_count,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)').run(id, input.title, JSON.stringify(document), JSON.stringify(titlePage), JSON.stringify(input.settings ?? defaultSettings), indexes(document).scenes.length, now, now);
  return getScreenplay(id)!;
}
export function saveScreenplay(id: string, input: z.infer<typeof saveSchema>): Screenplay | 'missing' | 'conflict' {
  return db().transaction(() => {
    const current = getScreenplay(id); if (!current) return 'missing' as const;
    if (current.revision !== input.baseRevision) return 'conflict' as const;
    const document = input.document ?? current.document;
    const title = input.title ?? (input.titlePage?.title.trim() || current.title);
    const titlePage = { ...(input.titlePage ?? current.titlePage), title };
    const result = db().prepare('UPDATE screenplays SET title=?, document=?, title_page=?, settings=?, revision=revision+1, scene_count=?, page_count=?, updated_at=? WHERE id=? AND revision=? AND deleted_at IS NULL').run(title, JSON.stringify(document), JSON.stringify(titlePage), JSON.stringify(input.settings ?? current.settings), indexes(document).scenes.length, input.pageCount === undefined ? current.pageCount : input.pageCount, new Date().toISOString(), id, input.baseRevision);
    return result.changes ? getScreenplay(id)! : 'conflict' as const;
  })();
}
export function deleteScreenplay(id: string, revision: number) {
  return db().prepare('UPDATE screenplays SET deleted_at=?,revision=revision+1 WHERE id=? AND revision=? AND deleted_at IS NULL').run(new Date().toISOString(), id, revision).changes > 0;
}
export function duplicateScreenplay(id: string) {
  const script = getScreenplay(id); if (!script) return null;
  return createScreenplay({ title: `${script.title.slice(0,243)} (copy)`, document: { ...script.document, content: script.document.content.map(b => ({ ...b, attrs: { id: randomUUID() } })) }, titlePage: script.titlePage, settings: script.settings });
}
export function loginAllowed(key: string) {
  const row = db().prepare('SELECT failures, window_start FROM login_attempts WHERE client_key=?').get(key) as {failures:number;window_start:number} | undefined;
  return !row || Date.now() - row.window_start > 15 * 60_000 || row.failures < 5;
}
export function failedLogin(key: string) {
  db().prepare(`INSERT INTO login_attempts VALUES (?,1,?) ON CONFLICT(client_key) DO UPDATE SET failures=CASE WHEN window_start < ? THEN 1 ELSE failures+1 END, window_start=CASE WHEN window_start < ? THEN excluded.window_start ELSE window_start END`).run(key, Date.now(), Date.now() - 900000, Date.now() - 900000);
}
export function reserveLogin(key: string) {
  return db().transaction(() => {
    const now = Date.now();
    db().prepare('DELETE FROM login_attempts WHERE window_start < ?').run(now - 900000);
    const global = db().prepare('SELECT failures FROM login_attempts WHERE client_key=?').get('__global__') as { failures: number } | undefined;
    if ((global?.failures ?? 0) >= 100 || !loginAllowed(key)) return { allowed: false, windowStart: '' };
    failedLogin('__global__'); failedLogin(key);
    const row = db().prepare('SELECT window_start FROM login_attempts WHERE client_key=?').get(key) as { window_start: number };
    return { allowed: true, windowStart: String(row.window_start) };
  })();
}
export function releaseLogin(key: string, windowStart: string) {
  db().prepare('UPDATE login_attempts SET failures=MAX(0,failures-1) WHERE client_key=? AND window_start=?').run(key, Number(windowStart));
}

export function getBoard(id:string) {
  const row=db().prepare(`SELECT b.revision,b.cards FROM screenplays s LEFT JOIN production_boards b
    ON s.id=b.screenplay_id WHERE s.id=? AND s.deleted_at IS NULL`).get(id) as {revision:number|null;cards:string|null}|undefined;
  return row && {revision:row.revision??0,cards:JSON.parse(row.cards??'[]')};
}
export function saveBoard(id:string,{revision,cards}:import('@/features/production/model').Board) {
  const d=db();
  return d.transaction(()=>{
    if(!d.prepare('SELECT 1 FROM screenplays WHERE id=? AND deleted_at IS NULL').get(id)) return -1;
    const result=revision===0
      ? d.prepare('INSERT OR IGNORE INTO production_boards VALUES (?,1,?)').run(id,JSON.stringify(cards))
      : d.prepare('UPDATE production_boards SET cards=?,revision=revision+1 WHERE screenplay_id=? AND revision=?').run(JSON.stringify(cards),id,revision);
    return result.changes?revision+1:0;
  }).immediate();
}
