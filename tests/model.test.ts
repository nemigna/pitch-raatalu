import { describe, it, expect } from 'vitest';
import { block, blankDocument, documentSchema, indexes, enterNext, tabNext, wordCount } from '@/features/screenplay/model';
import { findText } from '@/features/screenplay/search';
describe('canonical screenplay model', () => {
  it('validates all seven node types and mixed-script content', () => {
    const document = { type: 'doc', content: [block('sceneHeading','INT. HOUSE - NIGHT'),block('action','వంశీ opens the door.'),block('character','వంశీ'),block('dialogue','ఎవరు?'),block('parenthetical','(quietly)'),block('transition','CUT TO:'),block('shot','CLOSE ON THE KEY')] };
    expect(documentSchema.parse(document)).toEqual(document);
  });
  it('rejects arbitrary HTML, invalid IDs and unsupported marks', () => {
    expect(documentSchema.safeParse({type:'doc',content:[{type:'script',attrs:{id:crypto.randomUUID()}}]}).success).toBe(false);
    expect(documentSchema.safeParse({type:'doc',content:[{...block('action','hello'),attrs:{id:'not-a-uuid'}}]}).success).toBe(false);
    expect(documentSchema.safeParse({type:'doc',content:[{...block('action'),content:[{type:'text',text:'x',marks:[{type:'link',attrs:{href:'javascript:alert(1)'}}]}]}]}).success).toBe(false);
  });
  it('deduplicates cues and scene locations while preserving Telugu', () => {
    const data = indexes({ type:'doc',content:[block('character','KIRAN'),block('character',"KIRAN (V.O.)"),block('character',"KIRAN (CONT’D)"),block('character','వంశీ'),block('sceneHeading','EXT. RIVER BRIDGE - DAY'),block('sceneHeading','EXT. RIVER BRIDGE - NIGHT')] });
    expect(data.characters).toHaveLength(2);expect(data.characters[0].count).toBe(3);expect(data.locations[0]).toMatchObject({name:'RIVER BRIDGE',count:2});
  });
  it('defines the writing state transitions',()=>{expect(enterNext.character).toBe('dialogue');expect(enterNext.parenthetical).toBe('dialogue');expect(tabNext.action).toBe('character');expect(enterNext.transition).toBe('sceneHeading');});
  it('counts words using Unicode word segmentation',()=>{expect(wordCount({type:'doc',content:[block('dialogue','Hello world. ఎవరు?')]})).toBe(3);expect(wordCount(blankDocument())).toBe(0);});
});
describe('Unicode search',()=>{
  it('escapes regex characters and retains original offsets',()=>{expect(findText('a.b A.B aXb','a.b')).toEqual([{from:0,to:3},{from:4,to:7}]);});
  it('treats Telugu vowel signs and joining controls as word constituents',()=>{expect(findText('కిరణ్ కిరణ్‌తో కిరణ్','కిరణ్',false,true)).toEqual([{from:0,to:5},{from:15,to:20}]);});
  it('supports case and whole-word constraints',()=>{expect(findText('Kiran KIRAN Kirans','Kiran',true,true)).toEqual([{from:0,to:5}]);});
});
