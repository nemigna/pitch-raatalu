import { isAuthenticated } from '@/lib/auth';
import { json } from '@/lib/api';
export async function GET() { return json({ authenticated: await isAuthenticated() }); }
