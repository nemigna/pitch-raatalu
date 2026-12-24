import { redirect,notFound } from 'next/navigation';
import { isAuthenticated } from '@/lib/auth';
import { listScreenplays,getBoard } from '@/lib/storage';
import { Production } from '@/components/production';
import './workspace.css';

export default async function Workspace({searchParams}:{searchParams:Promise<{script?:string}>}) {
  if(!await isAuthenticated()) redirect('/login');
  const scripts=await listScreenplays();
  const id=(await searchParams).script;
  if(id===undefined && scripts.length) redirect('/workspace?script='+scripts[0].id);
  if(id!==undefined && !scripts.some(s=>s.id===id)) notFound();
  const initial=id?await getBoard(id):{revision:0,cards:[]};
  if(!initial) notFound();
  return <Production key={id} scripts={scripts} id={id} initial={initial}/>;
}
