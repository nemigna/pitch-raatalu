import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { writeRecovery, readRecovery, acknowledgeRecovery, clearRecovery } from '@/features/screenplay/recovery';
import { blankDocument, defaultSettings, defaultTitlePage, type Screenplay } from '@/features/screenplay/model';
const snapshot:Screenplay={id:crypto.randomUUID(),title:'Recovery test',document:blankDocument(),titlePage:defaultTitlePage('Recovery test'),settings:defaultSettings,revision:4,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),sceneCount:0,pageCount:1};
describe('IndexedDB recovery',()=>{
  it('commits a snapshot before acknowledging local persistence',async()=>{await writeRecovery({id:'commit',generation:1,baseRevision:4,snapshot,timestamp:Date.now()});expect((await readRecovery('commit'))?.snapshot).toEqual(snapshot);await clearRecovery('commit');});
  it('does not erase newer work when an earlier generation is acknowledged',async()=>{await writeRecovery({id:'race',generation:3,baseRevision:4,snapshot,timestamp:Date.now()});await acknowledgeRecovery('race',2,5);const pending=await readRecovery('race');expect(pending?.generation).toBe(3);expect(pending?.baseRevision).toBe(5);await acknowledgeRecovery('race',3,6);expect(await readRecovery('race')).toBeUndefined();});
  it('isolates pending drafts from two browser tabs',async()=>{await writeRecovery({id:'doc:tab1',generation:1,baseRevision:4,snapshot,timestamp:Date.now()});await writeRecovery({id:'doc:tab2',generation:1,baseRevision:4,snapshot:{...snapshot,title:'Other draft'},timestamp:Date.now()});await acknowledgeRecovery('doc:tab1',1,5);expect((await readRecovery('doc:tab2'))?.snapshot.title).toBe('Other draft');await clearRecovery('doc:tab2');});
});
