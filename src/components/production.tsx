'use client';
import { useEffect, useState, useRef, type DragEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, GripVertical, Plus, Check, MoreHorizontal, Trash2 } from 'lucide-react';
import { Shell } from './shell';
import { Dialog } from './ui/dialog';
import { api } from '@/lib/client';
import type { ScreenplayMeta } from '@/features/screenplay/model';
import { departments, colours, insertAt, duration, newCard, progress, states, type Board, type Card, type Department } from '@/features/production/model';

const sizeKey='pitch-raatalu.card-size';
const sizes=['Standard','Compact','Mini'] as const;

function Marker({state}:{state:typeof states[number]}) {
  return <i aria-hidden className={'stage-dot stage-'+states.indexOf(state)}>{state==='Completed'?<Check size={12} strokeWidth={3}/>:state==='Not applicable'?'–':null}</i>;
}

export function Production({scripts,id,initial}:{scripts:ScreenplayMeta[];id?:string;initial:Board}) {
  const router=useRouter();
  const [size,setSize]=useState<typeof sizes[number]>('Standard');
  useEffect(()=>{
    try {
      const saved=localStorage.getItem(sizeKey);
      setSize(sizes.find(item=>item===saved)??'Standard');
    } catch { /* Browser storage is optional. */ }
  },[]);
  const [{cards,revision},setBoard]=useState(initial);
  const [draft,edit]=useState<Card|null>(null);
  const [deleting,confirmDelete]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [weighted,weight]=useState(false);
  const [filter,filterBy]=useState<Department|null>(null);
  type Preview={from:number;to:number;slots:{x:number;y:number;w:number;h:number}[]};
  const drag=useRef<Preview|null>(null);
  const [preview,setPreview]=useState<Preview|null>(null);
  const [pending,setPending]=useState<Card[]|null>(null);
  const index=cards.findIndex(c=>c.id===draft?.id);
  const total=cards.reduce((n,c)=>n+c.seconds,0);
  const visible=(pending??cards).filter(c=>!filter||['Not started','In progress'].includes(c.status[filter]));
  function close(){ edit(null); confirmDelete(false); setError(''); }
  async function save(next:Card[]) {
    if(busy)return;
    setBusy(true);setError('');
    try {
      const saved=await api<{revision:number}>('/api/workspace','PUT',{id,cards:next,revision});
      setBoard({cards:next,revision:saved.revision});
      close();
    } catch(e){setError((e as Error).message);}
    finally {setBusy(false);}
  }
  // Measure once so the cards sliding under the pointer cannot change its destination.
  function startDrag(e:DragEvent<HTMLSpanElement>,from:number) {
    const article=e.currentTarget.closest('article')!;
    const rect=article.getBoundingClientRect();
    e.dataTransfer.effectAllowed='move';
    e.dataTransfer.setData('application/x-sequence',cards[from].id);
    e.dataTransfer.setDragImage(article,e.clientX-rect.left,e.clientY-rect.top);
    const slots=Array.from(article.parentElement!.children,child=>{
      const el=child as HTMLElement;
      return {x:el.offsetLeft,y:el.offsetTop,w:el.offsetWidth,h:el.offsetHeight};
    });
    drag.current={from,to:from,slots};
  }
  function cancelDrag(){
    drag.current=null;
    setPreview(null);
  }
  function dragOver(e:DragEvent<HTMLDivElement>){
    const current=drag.current;
    if(!current)return;
    e.preventDefault();
    e.dataTransfer.dropEffect='move';
    const rect=e.currentTarget.getBoundingClientRect();
    const x=e.clientX-rect.left, y=e.clientY-rect.top;
    let nearest=Infinity, to=current.to;
    current.slots.forEach((slot,i)=>{
      const distance=Math.max(0,slot.x-x,x-slot.x-slot.w)**2+Math.max(0,slot.y-y,y-slot.y-slot.h)**2;
      if(distance<nearest){nearest=distance;to=i;}
    });
    if(to!==current.to)drag.current={...current,to};
    setPreview(drag.current);
  }
  function drop(e:DragEvent<HTMLDivElement>){
    e.preventDefault();
    const current=drag.current;
    cancelDrag();
    if(!current||filter||busy||current.from===current.to)return;
    const next=insertAt(cards,current.from,current.to);
    setPending(next);
    void save(next).finally(()=>setPending(null));
  }
  const order=preview?insertAt(cards,preview.from,preview.to):pending??cards;
  async function create(){
    if(busy)return;
    setBusy(true);
    try{
      const script=await api<ScreenplayMeta>('/api/screenplays','POST',{});
      router.push('/screenplays/'+script.id);
    }catch(e){setError((e as Error).message);setBusy(false);}
  }
  const notice=error&&<div role="alert" className="notice error">{error} <button className="button small" onClick={()=>location.reload()}>Reload</button></div>;
  return <Shell production recent={scripts} activeId={id} onNavigate={path=>{if(!busy)router.push(path)}} onNew={create}
    header={<span role="status">{busy?'Saving…':error?'Save failed':id?'Saved':''}</span>}
    statusBar={<><span>Production workspace</span><span>{cards.length} sequences · {duration(total)}</span></>}>
    <div className="production">
      {!draft&&notice}
      {!id?<div className="empty-state"><h2>Create a screenplay to start your board</h2><button className="button primary" onClick={create}>New screenplay</button></div>:<>
      <div className="prod-top">
        <div><h1 className="eyebrow">WORKSPACE</h1>
          <select aria-label="Screenplay" value={id} disabled={busy} onChange={e=>router.push('/workspace?script='+e.target.value)}>
            {scripts.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
        </div>
        <div className="runtime"><Clock size={26}/><div><strong>{duration(total)}</strong>Estimated runtime</div></div>
        <button className="button primary" disabled={busy||cards.length>=500} onClick={()=>edit(newCard())}><Plus size={18}/>Add card</button>
      </div>
      <div className="prod-summary">
        {departments.map(d=>{
          const {percent,done,total}=progress(cards,d,weighted);
          return <button key={d} aria-pressed={filter===d} title={'Show pending '+d} onClick={()=>filterBy(filter===d?null:d)}>
            <span>{d}<b>{weighted?(total?percent+'%':'—'):done+'/'+total}</b></span>
            <span className="prod-track"><i style={{width:percent+'%'}}/></span>
          </button>
        })}
      </div>
      <div className="prod-tools">
        <h2>Sequences <small>{visible.length}</small></h2>
        {states.slice(0,3).map(s=><span key={s}><Marker state={s}/>{s}</span>)}
        <select aria-label="Card size" title="Card size" value={size} onChange={e=>{
          const next=sizes[e.target.selectedIndex];
          setSize(next);
          try { localStorage.setItem(sizeKey,next); } catch { /* Keep the session preference. */ }
        }}>
          {sizes.map(item=><option key={item} value={item}>{item} cards</option>)}
        </select>
        <select aria-label="Progress by" value={weighted?'runtime':'count'} onChange={e=>weight(e.target.value==='runtime')}>
          <option value="count">By sequence</option><option value="runtime">By runtime</option>
        </select>
        <select aria-label="Filter" value={filter??''} onChange={e=>filterBy(e.target.value as Department||null)}>
          <option value="">All sequences</option>{departments.map(d=><option key={d} value={d}>{d} pending</option>)}
        </select>
      </div>
      {!visible.length&&<div className="empty-state">{filter?<button className="button" onClick={()=>filterBy(null)}>No pending {filter.toLowerCase()} · Show all</button>:<p>Add your first card to track a shot or sequence.</p>}</div>}
      <div className="prod-grid" data-size={size} style={{gridTemplateRows:preview?.slots.filter(s=>s.x===0).map(s=>s.h+'px').join(' ')}} onDragOver={dragOver} onDrop={drop}>
        {visible.map((c,original)=>{
          const i=order.indexOf(c);
          const slot=preview?.slots[i], origin=preview?.slots[original];
          const gap=preview?.from===original;
          return <article key={c.id} className={gap?'prod-gap':preview?'prod-moving':''}
            data-slot={i+1} style={{background:colours[c.colour],
              transform:slot&&origin?`translate(${slot.x-origin.x}px,${slot.y-origin.y}px)`:undefined,
              height:slot?.h,overflow:slot?'hidden':undefined}}>
            <div className="prod-card-head">
              {!filter&&<span draggable={!busy} title="Drag to reorder" onDragStart={e=>startDrag(e,i)} onDragEnd={cancelDrag}><GripVertical size={18}/></span>}
              <b>{String(i+1).padStart(2,'0')}</b><Clock size={15}/>{duration(c.seconds)}
              <button className="icon-button" disabled={busy} aria-label={'Edit '+c.name} onClick={()=>edit(c)}><MoreHorizontal size={19}/></button>
            </div>
            <button className="prod-text" disabled={busy} onClick={()=>edit(c)}><strong title={c.name}>{c.name}</strong>{size==='Standard'&&c.description}</button>
            <div className="prod-stages">{departments.map(d=><label key={d} title={d+' · '+c.status[d]}>
              <Marker state={c.status[d]}/>{size==='Mini'?d.slice(0,3):d}
              <select disabled={busy} aria-label={c.name+' · '+d} value={c.status[d]} onChange={e=>void save(cards.map(x=>x===c?{...c,status:{...c.status,[d]:e.target.value}}:x))}>
                {states.map(s=><option key={s}>{s}</option>)}
              </select>
            </label>)}</div>
          </article>;
        })}
      </div>
      </>}
    </div>
    <Dialog open={!!draft} dismissible={!busy} onOpenChange={close} title={deleting?'Delete card?':index<0?'Add card':'Edit card'}>
      {draft&&<>{notice}{deleting?<><p>Remove “{draft.name}” and its production statuses?</p><div className="dialog-actions">
        <button className="button" disabled={busy} onClick={()=>confirmDelete(false)}>Cancel</button>
        <button className="button destructive" disabled={busy} onClick={()=>void save(cards.filter(c=>c.id!==draft.id))}>Delete card</button></div></>:
      <form onSubmit={e=>{
        e.preventDefault();
        const [m,s]=String(new FormData(e.currentTarget).get('time')).split(':').map(Number);
        const next={...draft,name:draft.name.trim(),seconds:m*60+s};
        const updated=cards.filter(c=>c.id!==draft.id);
        const position=Number(new FormData(e.currentTarget).get('position'));
        updated.splice(position?position-1:updated.length,0,next);
        void save(updated);
      }}>
        <label className="field">Name<input autoFocus required maxLength={120} value={draft.name} onChange={e=>edit({...draft,name:e.target.value})}/></label>
        <label className="field">Description<textarea rows={2} maxLength={500} value={draft.description} onChange={e=>edit({...draft,description:e.target.value})}/></label>
        <label className="field">Duration (MM:SS)<input name="time" required pattern="[0-9]{1,3}:[0-5][0-9]" title="Use minutes and seconds, e.g. 04:30" defaultValue={duration(draft.seconds)}/></label>
        {index>=0&&<label className="field">Sequence number<input name="position" type="number" min={1} max={cards.length} required defaultValue={index+1}/></label>}
        <div className="prod-colours">Colour {Object.entries(colours).map(([key,value])=><button key={key} title={key} aria-label={key} aria-pressed={key===draft.colour} type="button" style={{background:value}} onClick={()=>edit({...draft,colour:key as Card['colour']})}/>)}</div>
        <div className="dialog-actions">
          {index>=0&&<button type="button" className="icon-button danger" aria-label="Delete card" disabled={busy} onClick={()=>confirmDelete(true)}><Trash2 size={17}/></button>}
          <button type="button" className="button" disabled={busy} onClick={close}>Cancel</button>
          <button className="button primary" disabled={busy||!draft.name.trim()}>Save card</button>
        </div>
      </form>}</>}
    </Dialog>
  </Shell>;
}
