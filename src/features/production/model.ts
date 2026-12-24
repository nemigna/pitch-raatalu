import { z } from 'zod';

export const departments = ['Shooting','Editing','Dubbing','Music','Mixing','Grading'] as const;
export const states = ['Not started','In progress','Completed','Not applicable'] as const;
export const colours = {White:'#fff', Cream:'#fff8eb', Sky:'#eff7ff', Sage:'#eff9f1', Rose:'#fff1f4', Lavender:'#f4f1ff'};
export type Department = typeof departments[number];
const card = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(120),
  description: z.string().max(500),
  colour: z.enum(Object.keys(colours) as (keyof typeof colours)[]),
  seconds: z.int().min(0).max(59999),
  status: z.record(z.enum(departments), z.enum(states)),
}).strict();
export const boardSchema = z.object({
  revision: z.int().nonnegative(),
  cards: z.array(card).max(500).refine(cards => new Set(cards.map(c=>c.id)).size === cards.length),
}).strict();
export type Board = z.infer<typeof boardSchema>;
export type Card = z.infer<typeof card>;
export function newCard(): Card {
  return {id: crypto.randomUUID(), name:'', description:'', colour:'White', seconds:0,
    status: Object.fromEntries(departments.map(d=>[d,states[0]])) as Card['status']};
}
export function duration(seconds:number) {
  return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export function progress(cards:Card[], department:Department, weighted:boolean) {
  let done=0, total=0;
  for(const c of cards){
    if(c.status[department]==='Not applicable') continue;
    const units=weighted?c.seconds:1;
    total+=units;
    if(c.status[department]==='Completed') done+=units;
  }
  return {done,total,percent:total?Math.round(100*done/total):0};
}

// The destination is the final sequence number (zero-based), even across rows.
export function insertAt<T>(items:T[],from:number,to:number) {
  if(from===to || from<0 || to<0 || from>=items.length || to>=items.length) return items;
  const next=items.slice();
  const [item]=next.splice(from,1);
  next.splice(to,0,item);
  return next;
}
