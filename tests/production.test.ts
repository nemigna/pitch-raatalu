import { afterAll, expect, it } from 'vitest';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { boardSchema,insertAt,duration,newCard,progress } from '@/features/production/model';
import { db,createScreenplay,getScreenplay,deleteScreenplay,getBoard,saveBoard } from '@/lib/db';

const dir=mkdtempSync(path.join(tmpdir(),'production-test-'));
process.env.DATABASE_PATH=path.join(dir,'test.sqlite');
afterAll(()=>{db().close();rmSync(dir,{recursive:true,force:true});});

it('excludes inapplicable work and weights completed footage by seconds',()=>{
  const cards=[newCard(),newCard(),newCard()];
  cards[0].seconds=270; cards[1].seconds=90; cards[2].seconds=60;
  cards[0].status.Editing='Completed';
  cards[2].status.Editing='Not applicable';
  expect(progress(cards,'Editing',true).percent).toBe(75);
  expect(progress(cards,'Editing',false).percent).toBe(50);
  expect(duration(3901)).toBe('65:01');
  expect(progress([], 'Music',true).percent).toBe(0);
});
it('keeps boards independent from text revisions and rejects stale writes',()=>{
  const {id}=createScreenplay({title:'Test'});
  const cards=[{...newCard(),name:'Home',seconds:42}];
  expect(boardSchema.safeParse({cards:[...cards,...cards],revision:0}).success).toBe(false);
  expect(saveBoard(id,{cards,revision:0})).toBe(1);
  expect(saveBoard(id,{cards:[],revision:0})).toBe(0);
  expect(getBoard(id)).toEqual({revision:1,cards});
  expect(getScreenplay(id)?.revision).toBe(0);
  expect(saveBoard(id,{cards:[],revision:1})).toBe(2);
  expect(deleteScreenplay(id,0)).toBe(true);
  expect(getBoard(id)).toBeUndefined();
  expect(saveBoard(id,{cards,revision:2})).toBe(-1);
});

it('inserts at the indicated position and preserves the order of every other card',()=>{
  const original=[1,2,3,4,5,6,7,8,9,10];
  const earlier=insertAt(original,6,3);
  expect(earlier).toEqual([1,2,3,7,4,5,6,8,9,10]);
  expect(insertAt(earlier,3,6)).toEqual(original);
  expect(insertAt(original,9,3)).toEqual([1,2,3,10,4,5,6,7,8,9]);
  expect(insertAt(original,3,3)).toBe(original);
});
