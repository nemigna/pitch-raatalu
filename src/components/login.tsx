'use client';
import { useState } from 'react';
import { useStorageBackend } from './storage-provider';
import { Clapperboard, LockKeyhole, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { api } from '@/lib/client';
export function Login() {
  const cloud = useStorageBackend() === 'supabase';
  const [password,setPassword] = useState(''), [busy,setBusy] = useState(false), [error,setError] = useState(''), [visible,setVisible] = useState(false);
  return <main className="login-page"><div className="login-brand"><Clapperboard size={31}/><span>Pitch Raatalu <small lang="te">పిచ్చి రాతలు</small></span></div><section className="login-form"><div className="eyebrow">YOUR WRITING ROOM</div><h1>Make room for<br/>your next story.</h1><p>One quiet workspace. All your screenplays.</p><form onSubmit={async e => { e.preventDefault(); setBusy(true); setError(''); try { await api('/api/auth/login','POST',{password}); window.location.assign('/'); } catch(e) { setError((e as Error).message); setBusy(false); } }}><label htmlFor="password">Workspace password</label><div className="password-input"><LockKeyhole size={18}/><input id="password" type={visible?'text':'password'} autoComplete="current-password" autoFocus required value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className="icon-button" aria-label={visible?'Hide password':'Show password'} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary login-submit" disabled={busy}>{busy?'Opening workspace…':'Enter workspace'}<ArrowRight size={18}/></button></form><p className="login-note">{cloud?'Your saved stories are available on every device.':'Your stories stay on this computer.'}</p></section><footer>English & తెలుగు <span>•</span> Made for the page.</footer></main>;
}
