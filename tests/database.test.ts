import { afterAll, describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { block } from '@/features/screenplay/model';
const directory=mkdtempSync(path.join(tmpdir(),'pitch-raatalu-test-'));process.env.DATABASE_PATH=path.join(directory,'test.sqlite');
const {db,createScreenplay,getScreenplay,saveScreenplay,listScreenplays,duplicateScreenplay,deleteScreenplay,loginAllowed,failedLogin}=await import('@/lib/db');
afterAll(()=>{db().close();rmSync(directory,{recursive:true,force:true});});
describe('durable local storage',()=>{
  it('saves only matching revisions and never overwrites a newer draft',()=>{
    const original=createScreenplay({title:'Conflict test'});
    const saved=saveScreenplay(original.id,{baseRevision:0,document:{type:'doc',content:[block('action','Newer content')]}});
    expect(saved).toMatchObject({revision:1});expect(saveScreenplay(original.id,{baseRevision:0,title:'Stale overwrite'})).toBe('conflict');expect(getScreenplay(original.id)?.document.content[0].content?.[0]).toMatchObject({text:'Newer content'});
  });
  it('synchronizes title metadata, duplicates independently and soft-deletes',()=>{
    const original=createScreenplay({title:'Original'});const renamed=saveScreenplay(original.id,{baseRevision:0,title:'Renamed'});expect(renamed).toMatchObject({title:'Renamed',titlePage:{title:'Renamed'}});
    const duplicate=duplicateScreenplay(original.id)!;expect(duplicate.revision).toBe(0);expect(duplicate.id).not.toBe(original.id);expect(duplicate.document.content[0].attrs.id).not.toBe(original.document.content[0].attrs.id);
    expect(deleteScreenplay(original.id,0)).toBe(false);expect(deleteScreenplay(original.id,1)).toBe(true);expect(getScreenplay(original.id)).toBeNull();expect(getScreenplay(duplicate.id)).not.toBeNull();
  });
  it('lists metadata only and escapes wildcard searches',()=>{createScreenplay({title:'100% story'});const list=listScreenplays('%');expect(list).toHaveLength(1);expect(list[0]).not.toHaveProperty('document');});
  it('persists login failures and expires the rate limit',()=>{const key='test-client';expect(loginAllowed(key)).toBe(true);for(let i=0;i<5;i++)failedLogin(key);expect(loginAllowed(key)).toBe(false);db().prepare('UPDATE login_attempts SET window_start=? WHERE client_key=?').run(Date.now()-900001,key);expect(loginAllowed(key)).toBe(true);});
});
