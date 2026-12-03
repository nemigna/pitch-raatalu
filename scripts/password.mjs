import { randomBytes, scryptSync } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
const terminal = createInterface({ input: process.stdin, output: process.stdout });
const password = await terminal.question('New workspace password (visible input): '); terminal.close();
if (password.length < 10) throw new Error('Use at least 10 characters.');
const salt = randomBytes(16).toString('hex');
console.log(`WORKSPACE_PASSWORD_HASH=scrypt:${salt}:${scryptSync(password, salt, 64).toString('hex')}`);
console.log('Put this in .env.local and increment SESSION_VERSION to invalidate existing sessions.');
