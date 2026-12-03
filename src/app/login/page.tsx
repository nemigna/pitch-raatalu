import { redirect } from 'next/navigation';
import { isAuthenticated } from '@/lib/auth';
import { Login } from '@/components/login';
export const dynamic = 'force-dynamic';
export default async function LoginPage() { if (await isAuthenticated()) redirect('/'); return <Login/>; }
