import { redirect, notFound } from 'next/navigation';
import { isAuthenticated } from '@/lib/auth';
import { getScreenplay, listScreenplays } from '@/lib/storage';
import { ScreenplayWorkspace } from '@/components/editor/workspace';
export const dynamic = 'force-dynamic';
export default async function ScreenplayPage({ params }: { params: Promise<{id:string}> }) {
  if (!await isAuthenticated()) redirect('/login'); const { id } = await params;
  const script = await getScreenplay(id); if (!script) notFound();
  return <ScreenplayWorkspace initial={script} recent={await listScreenplays()}/>;
}
