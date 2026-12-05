'use client';
import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { screenplayNodes, ScreenplayKeys, TeluguTransliteration, SearchHighlight, Pagination, paginationKey } from '@/features/screenplay/extensions';
import { typingMode } from '@/features/screenplay/transliterate';
import { indexes, type ScriptDocument, type ScriptSettings, type ElementType } from '@/features/screenplay/model';
import { dimensions, paginate, type LayoutResult } from '@/features/screenplay/layout';
export function ScriptCanvas({ initialDocument, settings, zoom, language, onChange, onReady, onSelection, onLayout, onSave, onFind }: { initialDocument: ScriptDocument; settings: ScriptSettings; zoom: number; language: string; onChange: (doc:ScriptDocument)=>void; onReady: (editor:Editor)=>void; onSelection:(type:ElementType,id:string)=>void; onLayout:(layout:LayoutResult)=>void; onSave:()=>void; onFind:(replace:boolean)=>void }) {
  const handlers=useRef({onChange,onReady,onSelection,onLayout,onSave,onFind}); handlers.current={onChange,onReady,onSelection,onLayout,onSave,onFind};
  const [suggestions,setSuggestions]=useState<string[]>([]), [highlight,setHighlight]=useState(0);
  const suggestionRef=useRef<string[]>([]), highlightRef=useRef(0), dismissed=useRef('');
  const [pageHeight,setPageHeight]=useState(dimensions(settings.paperSize).height);
  const layoutTimer=useRef<ReturnType<typeof setTimeout>|null>(null), settingsRef=useRef(settings);settingsRef.current=settings;
  const editor=useEditor({
    immediatelyRender:false, shouldRerenderOnTransaction:false,
    extensions:[StarterKit.configure({paragraph:false,heading:false,blockquote:false,bulletList:false,orderedList:false,listItem:false,listKeymap:false,code:false,codeBlock:false,horizontalRule:false,link:false,strike:false,trailingNode:false}),...screenplayNodes,TeluguTransliteration,ScreenplayKeys,SearchHighlight,Pagination],
    content:initialDocument,
    editorProps:{ attributes:{class:'screenplay-editor',role:'textbox','aria-label':'Screenplay editor','aria-multiline':'true',spellcheck:'false'},
      handleKeyDown(view,event){
        if(event.isComposing||view.composing)return false;
        if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='s'){event.preventDefault();handlers.current.onSave();return true;}
        if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='f'){event.preventDefault();handlers.current.onFind(event.shiftKey);return true;}
        if(suggestionRef.current.length){
          if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();const next=(highlightRef.current+(event.key==='ArrowDown'?1:-1)+suggestionRef.current.length)%suggestionRef.current.length;highlightRef.current=next;setHighlight(next);return true;}
          if(event.key==='Escape'){dismissed.current=`${view.state.selection.$from.parent.attrs.id}:${view.state.selection.$from.parent.textContent}`;suggestionRef.current=[];setSuggestions([]);return true;}
          if(event.key==='Enter'){event.preventDefault();acceptSuggestion(suggestionRef.current[highlightRef.current]);return true;}
        }
        return false;
      },
    },
    onCreate({editor}){handlers.current.onReady(editor);editor.view.dispatch(editor.state.tr.setMeta('normalize',true));select(editor);scheduleLayout(editor);},
    onUpdate({editor}){handlers.current.onChange(editor.getJSON() as unknown as ScriptDocument);select(editor);scheduleLayout(editor);},
    onSelectionUpdate({editor}){select(editor);},
  });
  function select(ed:Editor){
    const parent=ed.state.selection.$from.parent, type=parent.type.name as ElementType;
    handlers.current.onSelection(type,parent.attrs.id);
    const value=parent.textContent, prefix=value.normalize('NFC').toLocaleUpperCase();
    let list:string[]=[];
    if(!ed.view.composing&&ed.state.selection.empty&&dismissed.current!==`${parent.attrs.id}:${value}`){
      const derived=indexes(ed.getJSON() as unknown as ScriptDocument);
      if(type==='character')list=derived.characters.map(c=>c.name).filter(s=>s.toLocaleUpperCase().startsWith(prefix)&&s.toLocaleUpperCase()!==prefix);
      if(type==='sceneHeading'){
        const base=['INT. ','EXT. ','INT./EXT. ',...derived.scenes.map(s=>s.title)];
        const locationPrefix=value.match(/^(INT\.?|EXT\.?|INT\.\/EXT\.?)\s+/i)?.[0];
        if(locationPrefix)base.push(...derived.locations.map(l=>`${locationPrefix}${l.name} - `));
        const timePrefix=value.match(/^(.*\s[-–—]\s)/)?.[1];if(timePrefix)base.push(...['DAY','NIGHT','MORNING','EVENING','DUSK','DAWN','CONTINUOUS','LATER'].map(t=>timePrefix+t));
        list=[...new Set(base)].filter(s=>s.toLocaleUpperCase().startsWith(prefix)&&s.toLocaleUpperCase()!==prefix);
      }
    }
    list=list.slice(0,6);suggestionRef.current=list;setSuggestions(list);highlightRef.current=0;setHighlight(0);
  }
  function acceptSuggestion(value:string){
    if(!editor)return;const {$from}=editor.state.selection;
    dismissed.current=`${$from.parent.attrs.id}:${value}`;
    editor.chain().focus().insertContentAt({from:$from.start(),to:$from.end()},{type:'text',text:value}).run();suggestionRef.current=[];setSuggestions([]);
  }
  function scheduleLayout(ed:Editor){
    if(layoutTimer.current)clearTimeout(layoutTimer.current);
    layoutTimer.current=setTimeout(async()=>{await document.fonts.ready;if(ed.isDestroyed)return;
      const result=paginate(ed.getJSON() as unknown as ScriptDocument,settingsRef.current);const size=dimensions(settingsRef.current.paperSize);
      ed.view.dispatch(ed.state.tr.setMeta(paginationKey,result).setMeta('addToHistory',false));setPageHeight(result.pages.length*size.height+(result.pages.length-1)*24);handlers.current.onLayout(result);
    },180);
  }
  useEffect(()=>{typingMode.language=language;},[language]);
  useEffect(()=>{if(editor)scheduleLayout(editor);},[editor,settings.paperSize]);
  useEffect(()=>()=>{if(layoutTimer.current)clearTimeout(layoutTimer.current);},[]);
  const size=dimensions(settings.paperSize);
  return <div className="canvas-scroll" onMouseDown={e=>{if((e.target as HTMLElement).classList.contains('canvas-scroll'))editor?.commands.focus();}}><div className="paper-scaler" style={{zoom:zoom/100}}><div className={`script-paper ${settings.sceneNumbers?'with-scene-numbers':''} ${settings.pageNumbers?'with-page-numbers':''}`} style={{width:size.width,minHeight:pageHeight,'--paper-width':`${size.width}px`,'--paper-height':`${size.height}px`} as React.CSSProperties} lang={language==='te'?'te':'en'}><EditorContent editor={editor}/></div></div>{suggestions.length>0&&editor?.isFocused&&<div className="autocomplete" role="listbox" aria-label="Screenplay suggestions"><div className="suggestion-hint">{editor.state.selection.$from.parent.type.name==='character'?'CHARACTERS':'SCENE HEADING'}<small>↑ ↓ to choose · Enter to insert · Esc to dismiss</small></div>{suggestions.map((s,i)=><button key={s} role="option" aria-selected={i===highlight} className={i===highlight?'selected':''} onMouseDown={e=>{e.preventDefault();acceptSuggestion(s);}}>{s}</button>)}</div>}</div>;
}
