// @vitest-environment jsdom
import { afterEach, describe, it, expect } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { screenplayNodes, ScreenplayKeys, SearchHighlight, searchKey } from '@/features/screenplay/extensions';
import { block, type ScriptDocument } from '@/features/screenplay/model';
let editor:Editor;
function open(document:ScriptDocument){editor=new Editor({element:window.document.createElement('div'),extensions:[StarterKit.configure({paragraph:false,heading:false,blockquote:false,bulletList:false,orderedList:false,listItem:false,listKeymap:false,code:false,codeBlock:false,horizontalRule:false,link:false,strike:false,trailingNode:false}),...screenplayNodes,ScreenplayKeys,SearchHighlight],content:document});return editor;}
function key(value:string){const event=new KeyboardEvent('keydown',{key:value,bubbles:true,cancelable:true});editor.view.someProp('handleKeyDown',handler=>handler(editor.view,event));}
afterEach(()=>editor?.destroy());
describe('structured editor behavior',()=>{
  it('changes scene → action → character → dialogue through keyboard commands',()=>{open({type:'doc',content:[block('sceneHeading','INT. HOUSE - NIGHT')]});editor.commands.setTextSelection(editor.state.doc.content.size-1);key('Enter');expect(editor.state.selection.$from.parent.type.name).toBe('action');key('Tab');expect(editor.state.selection.$from.parent.type.name).toBe('character');editor.commands.insertContent('kiran');expect(editor.state.selection.$from.parent.textContent).toBe('KIRAN');key('Enter');expect(editor.state.selection.$from.parent.type.name).toBe('dialogue');});
  it('splits within a block without dropping either half and assigns unique IDs',()=>{open({type:'doc',content:[block('action','Hello world')]});editor.commands.setTextSelection(6);key('Enter');expect(editor.state.doc.child(0).textContent).toBe('Hello');expect(editor.state.doc.child(1).textContent).toBe(' world');expect(editor.state.doc.child(0).attrs.id).not.toBe(editor.state.doc.child(1).attrs.id);});
  it('leaves IME Enter untouched',()=>{open({type:'doc',content:[block('character','వంశీ')]});editor.commands.setTextSelection(editor.state.doc.content.size-1);Object.defineProperty(editor.view,'composing',{value:true,configurable:true});editor.view.dom.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',keyCode:13,isComposing:true,bubbles:true,cancelable:true}));expect(editor.state.doc.childCount).toBe(1);});
  it('changes element type without dropping inline marks',()=>{const b=block('action','Hello');b.content=[{type:'text',text:'Hello',marks:[{type:'bold'}]}];open({type:'doc',content:[b]});editor.commands.setNode('dialogue');expect(editor.state.doc.child(0).firstChild?.marks[0].type.name).toBe('bold');expect(editor.state.doc.child(0).textContent).toBe('Hello');});
  it('finds text split across inline marks using document positions',()=>{const b=block('dialogue');b.content=[{type:'text',text:'Who '},{type:'text',text:'is',marks:[{type:'bold'}]},{type:'text',text:' there?'}];open({type:'doc',content:[b]});editor.view.dispatch(editor.state.tr.setMeta(searchKey,{query:'Who is'}));expect(searchKey.getState(editor.state)?.matches).toEqual([{from:1,to:7}]);});
});
