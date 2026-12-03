import { existsSync, writeFileSync } from 'node:fs';
import { randomBytes, scryptSync } from 'node:crypto';
if (existsSync('.env.local')) { console.log('Existing .env.local retained.'); process.exit(0); }
const salt = randomBytes(16).toString('hex');
const hash = scryptSync('pitchraatalu', salt, 64).toString('hex');
writeFileSync('.env.local', `WORKSPACE_PASSWORD_HASH=scrypt:${salt}:${hash}\nSESSION_SECRET=${randomBytes(48).toString('hex')}\nSESSION_VERSION=1\n`, { mode: 0o600 });
console.log('Local environment created. Workspace password: pitchraatalu');
