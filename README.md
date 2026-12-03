# Pitch Raatalu

A screenplay workspace for English and Telugu, built from the supplied technical specification and screenshot. Next.js App Router, React, TypeScript, Tiptap/ProseMirror, Tailwind CSS, Radix dialogs, SQLite locally and a server-only Supabase cloud adapter.

## Run locally

```sh
npm ci
node scripts/setup-local.mjs
npm run dev
```

Open **http://127.0.0.1:3000**. The initial local workspace password is **`pitchraatalu`**. Setup creates a unique signing secret and a salted scrypt password hash in the ignored `.env.local`; it never replaces an existing configuration. The development server binds to this computer's loopback interface.

Three editable sample scripts are created once, including Project Kattu from the reference. Counts reflect actual content, rather than the illustrative 112 pages in the screenshot.

For a production-mode local run:

```sh
npm run build
npm start
```

Tested with Node 22.12.0. Dependencies and the lockfile are pinned. `better-sqlite3` 11.10.0 is intentionally used because 13.2.0 crashed with this machine's Node runtime.

## Working features

- Shared-password login, signed seven-day HttpOnly session, durable login throttling, origin checks, payload limits, and protected APIs.
- Create, open, rename, duplicate, search, sort, and soft-delete screenplays.
- Seven semantic screenplay elements, inline bold/italic/underline, hard breaks, clipboard, undo/redo, and stable block IDs.
- Enter/Tab writing transitions; Cmd/Ctrl+1–7 for element types; Cmd/Ctrl+S to save. Cmd/Ctrl+Escape moves keyboard focus out of the editor.
- Character and location suggestions, scene navigation, and character/location indexes.
- English/Telugu and mixed-script text with bundled Courier Prime and Noto Sans Telugu. The language selector sets the input language hint; use the device's Telugu keyboard. Transliteration is not implemented.
- Find/replace with case and Unicode whole-word options. Replace-all is a single undo operation.
- Revision-checked autosave, IndexedDB pending snapshots, recovery prompt, conflict copy/export, reauthentication, and multiple-tab notice.
- Title-page metadata, Letter/A4, optional scene/page numbers, zoom, and collapsible panels.
- Browser-measured live page gaps and a separate immutable print snapshot, including long-dialogue continuation markers.
- UTF-8 Fountain import/export with emphasis and hard breaks. Unsupported constructs prompt before import and are retained as action text. Shot elements use a documented `[[pitch-raatalu:shot]]` note plus forced action; other Fountain apps treat these as action.

## Storage and scope

The local workspace stores durable scripts in `.local/screenplays.sqlite`, with SQLite WAL transactions and atomic revision checks. The database, recovery data, and environment secrets are excluded from source control. IndexedDB is a recovery cache, not the primary database.

The **cloud foundation is implemented and tested locally**: async storage adapters, Supabase CRUD and revision checks, RLS migration, atomic database login throttling, protected production origin, preview isolation, a non-overwriting migration helper, backup/restore rehearsal and Vercel/CI configuration. Select `STORAGE_BACKEND=supabase` only after configuring a project. There is no automatic fallback to SQLite during a cloud outage.

Source repository: [nemigna/pitch-raatalu](https://github.com/nemigna/pitch-raatalu). Supabase is provisioned in Mumbai and its database checks pass. Vercel is linked to this repository and the initial build passed. Production still needs the Supabase server key, a redeployment and hosted verification; local drafts have not been imported. Follow [the deployment and operations guide](docs/cloud-deployment.md). Local data/configuration remains unchanged.

Pagination is an initial measured layout implementation. Multi-page mixed-language dialogue, page boundaries, and continuation markers have been checked in the browser. Broad 120–200-page benchmarks, native Telugu IME testing on Windows, and actual exported PDF font embedding/text extraction remain release checks. The browser print invocation and HTML preview were tested in Codex's browser; use desktop Chrome/Edge for the final Save as PDF dialog, choose no margins, and disable browser headers/footers.

Dashboard currently loads up to 100 scripts. The list API accepts `q`, `sort`, and `offset`; a dashboard load-more interface is not yet implemented. Mobile supports a reduced writing layout; the full navigator is available on desktop.

## Validation

```sh
npm test             # 33 model, Fountain, database, editor, recovery and cloud tests
npm run typecheck
npm run build
# With an isolated PostgreSQL instance (see deployment guide):
npm run test:postgres # 17 SQL, permissions, concurrency, limiter and backup/restore checks
# With the local app running:
node scripts/check-api.mjs
```

The API check performs 16 checks and soft-deletes only its own temporary records. Set `TEST_PASSWORD` if the password was changed, and `TEST_BASE_URL` if using a different local port.

Browser checks covered password login, opening and creating scripts, Enter/Tab transitions, automatic English uppercasing, mixed Telugu text, manual/autosave, reload persistence, find/replace and single-step undo, and multi-page print preview. The stored source document excludes page gaps and continuation text.

## Local administration

Change the password with `npm run password`, put the printed hash in `.env.local`, and increment `SESSION_VERSION` to invalidate previous sessions. Restart the server. Password entry in this helper is visible in the terminal; it is never sent to a remote service.

Create a consistent SQLite backup:

```sh
node scripts/local-data.mjs backup /absolute/path/to/backup.sqlite
```

Keep backups outside the repository, preferably on an encrypted disk. Test restoration to a separate file by setting `DATABASE_PATH` to that file and starting a separate local instance. Do not copy an actively written SQLite file without its WAL; use the backup helper.

List and restore soft-deleted scripts:

```sh
node scripts/local-data.mjs trash
node scripts/local-data.mjs restore SCREENPLAY_UUID
```

Restoration increments the revision so an old editor tab cannot overwrite the restored record.

## Source map

- `src/app`: pages and authenticated route handlers.
- `src/components`: workspace shell, dashboard, editor, and print view.
- `src/features/screenplay`: canonical schema, keyboard extensions, indexes, search, layout, Fountain, and recovery.
- `src/lib`: async storage facade, SQLite/Supabase adapters, authentication, API validation, and client requests.
- `tests`: isolated tests; database tests use temporary databases.
- `scripts`: local setup, password hashing, API/PostgreSQL checks, migration and data administration.
- `supabase/migrations`: versioned SQL schema, permissions and atomic login limiter.
- `docs/cloud-deployment.md`: cloud setup, cutover and operational procedures.

Main dependency licenses: MIT (Next.js, React, Tiptap, Tailwind, Radix, better-sqlite3, jose, Zod, Vitest), ISC (Lucide), Apache-2.0 (TypeScript), and SIL Open Font License 1.1 (Courier Prime, Noto Sans Telugu). Font license files are included in their installed packages.
