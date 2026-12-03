import { redirect } from 'next/navigation';
import { isAuthenticated } from '@/lib/auth';
import { listScreenplays } from '@/lib/storage';
import { Dashboard } from '@/components/dashboard';
export const dynamic = 'force-dynamic';
export default async function Home() { if (!await isAuthenticated()) redirect('/login'); return <Dashboard initial={await listScreenplays()}/>; }
