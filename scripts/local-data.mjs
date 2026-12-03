import Database from 'better-sqlite3';
import path from 'node:path';
import { existsSync } from 'node:fs';
const [command, argument] = process.argv.slice(2);
const source = process.env.DATABASE_PATH || path.join(process.cwd(), '.local', 'screenplays.sqlite');
if (!existsSync(source)) throw new Error('Local database not found. Start the app first or set DATABASE_PATH.');
const database = new Database(source);
try {
  if (command === 'backup' && argument) {
    const destination = path.resolve(argument);
    if (existsSync(destination)) throw new Error('Destination already exists. Choose a new filename.');
    await database.backup(destination);
    console.log(`Backup created: ${destination}`);
  } else if (command === 'trash') {
    console.table(database.prepare('SELECT id, title, deleted_at FROM screenplays WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC').all());
  } else if (command === 'restore' && argument) {
    const result = database.prepare('UPDATE screenplays SET deleted_at=NULL, revision=revision+1, updated_at=? WHERE id=? AND deleted_at IS NOT NULL').run(new Date().toISOString(), argument);
    console.log(result.changes ? 'Screenplay restored.' : 'No deleted screenplay with that ID.');
  } else {
    console.log('Usage: node scripts/local-data.mjs backup PATH | trash | restore UUID');
    process.exitCode = 1;
  }
} finally { database.close(); }
