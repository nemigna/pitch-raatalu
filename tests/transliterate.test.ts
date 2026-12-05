// @vitest-environment jsdom
import { afterEach, describe, it, expect } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { screenplayNodes, ScreenplayKeys, TeluguTransliteration } from '@/features/screenplay/extensions';
import { transliterateTelugu, typingMode } from '@/features/screenplay/transliterate';
import { block, type ScriptDocument } from '@/features/screenplay/model';

describe('Telugu transliteration engine', () => {
  it('converts the lekhini.org examples', () => {
    expect(transliterateTelugu('halO')).toBe('హలో');
    expect(transliterateTelugu('elA')).toBe('ఎలా');
    expect(transliterateTelugu('unnAru')).toBe('ఉన్నారు');
    expect(transliterateTelugu('telugu')).toBe('తెలుగు');
  });
  it('maps anusvara, అరసున్న and visarga like lekhini', () => {
    expect(transliterateTelugu('a@m')).toBe('అఁ');
    expect(transliterateTelugu('aM')).toBe('అం');
    expect(transliterateTelugu('a@h')).toBe('అః');
    expect(transliterateTelugu('telu@Mgu')).toBe('తెలుఁగు');
    expect(transliterateTelugu('gatam gata@h')).toBe('గతం గతః');
  });
  it('turns n and m into anusvara before other consonants, and & forces the conjunct', () => {
    expect(transliterateTelugu('aamlam')).toBe('ఆంలం');
    expect(transliterateTelugu('kaanpu')).toBe('కాంపు');
    expect(transliterateTelugu('paanpu')).toBe('పాంపు');
    expect(transliterateTelugu('naancu')).toBe('నాంచు');
    expect(transliterateTelugu('aam&lam')).toBe('ఆమ్లం');
    expect(transliterateTelugu('kaan&pu')).toBe('కాన్పు');
    expect(transliterateTelugu('vamsi')).toBe('వంసి');
    expect(transliterateTelugu('unnAru')).toBe('ఉన్నారు'); // geminate stays a conjunct
  });
  it('joins consonant clusters with హలంత్', () => {
    expect(transliterateTelugu('shAstra')).toBe('షాస్త్ర');
    expect(transliterateTelugu('kshatriya')).toBe('క్షత్రియ');
    expect(transliterateTelugu('ram')).toBe('రం');
    expect(transliterateTelugu('nenu')).toBe('నెను');
  });
  it('treats capitals and primes as long vowels and aspirated or retroflex letters', () => {
    expect(transliterateTelugu('A')).toBe('ఆ');
    expect(transliterateTelugu('I')).toBe('ఈ');
    expect(transliterateTelugu('U')).toBe('ఊ');
    expect(transliterateTelugu('E')).toBe('ఏ');
    expect(transliterateTelugu('O')).toBe('ఓ');
    expect(transliterateTelugu('Ka')).toBe('ఖ');
    expect(transliterateTelugu('Ta')).toBe('ట');
    expect(transliterateTelugu('Na')).toBe('ణ');
    expect(transliterateTelugu('ta')).toBe('త');
    expect(transliterateTelugu('tha')).toBe('థ');
    expect(transliterateTelugu("th'a")).toBe('ఠ');
    expect(transliterateTelugu('Pa')).toBe('ఫ');
    expect(transliterateTelugu('Ca')).toBe('ఛ');
  });
  it('supports lekhini vowel aliases', () => {
    expect(transliterateTelugu('oo')).toBe('ఊ');
    expect(transliterateTelugu('ia')).toBe('ఈ');
    expect(transliterateTelugu('ea')).toBe('ఏ');
    expect(transliterateTelugu('oa')).toBe('ఓ');
    expect(transliterateTelugu('ou')).toBe('ఔ');
    expect(transliterateTelugu('R')).toBe('ఋ');
    expect(transliterateTelugu('Ru')).toBe('ౠ');
    expect(transliterateTelugu('~l')).toBe('ఌ');
    expect(transliterateTelugu('~L')).toBe('ౡ');
  });
  it('supports lekhini special tokens', () => {
    expect(transliterateTelugu('~ca')).toBe('ౘ');
    expect(transliterateTelugu('~ja')).toBe('ౙ');
    expect(transliterateTelugu('~ma')).toBe('ఙ');
    expect(transliterateTelugu('~na')).toBe('ఞ');
    expect(transliterateTelugu('~ra')).toBe('ఱ');
    expect(transliterateTelugu('$$')).toBe('₹');
    expect(transliterateTelugu('Daa~||')).toBe('డా॥');
    expect(transliterateTelugu('vad^dha')).toBe('వద్ధ');
  });
  it('keeps ##…## and `…` escapes in English', () => {
    expect(transliterateTelugu('##Telugu##')).toBe('Telugu');
    expect(transliterateTelugu('`English`')).toBe('English');
    expect(transliterateTelugu('telugu (##Telugu##)')).toBe('తెలుగు (Telugu)');
  });
  it('leaves Telugu text, digits and punctuation untouched', () => {
    expect(transliterateTelugu('హలో')).toBe('హలో');
    expect(transliterateTelugu('2024')).toBe('2024');
    expect(transliterateTelugu('halO, elA unnAru?')).toBe('హలో, ఎలా ఉన్నారు?');
  });
});

let editor: Editor;
function open(document: ScriptDocument) {
  editor = new Editor({ element: window.document.createElement('div'), extensions: [StarterKit.configure({ paragraph: false, heading: false, blockquote: false, bulletList: false, orderedList: false, listItem: false, listKeymap: false, code: false, codeBlock: false, horizontalRule: false, link: false, strike: false, trailingNode: false }), ...screenplayNodes, TeluguTransliteration, ScreenplayKeys], content: document });
  return editor;
}
function key(value: string) {
  const event = new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true });
  editor.view.someProp('handleKeyDown', handler => handler(editor.view, event));
}
afterEach(() => { editor?.destroy(); typingMode.language = 'en'; });

describe('Telugu transliteration in the editor', () => {
  it('converts the word before the cursor on separator keys in Telugu mode', () => {
    open({ type: 'doc', content: [block('action')] });
    typingMode.language = 'te';
    editor.commands.insertContent('nenu');
    key(' ');
    expect(editor.state.doc.child(0).textContent).toBe('నెను');
  });
  it('also converts on Enter before the block is split', () => {
    open({ type: 'doc', content: [block('action')] });
    typingMode.language = 'te';
    editor.commands.insertContent('halO');
    key('Enter');
    expect(editor.state.doc.child(0).textContent).toBe('హలో');
  });
  it('keeps scheme characters like primes and escapes inside the word', () => {
    open({ type: 'doc', content: [block('action')] });
    typingMode.language = 'te';
    editor.commands.insertContent("aam&lam");
    key(' ');
    expect(editor.state.doc.child(0).textContent).toBe('ఆమ్లం');
  });
  it('does nothing in English mode', () => {
    open({ type: 'doc', content: [block('action')] });
    editor.commands.insertContent('nenu');
    key(' ');
    expect(editor.state.doc.child(0).textContent).toBe('nenu');
  });
  it('skips words that already contain Telugu', () => {
    open({ type: 'doc', content: [block('action')] });
    typingMode.language = 'te';
    editor.commands.insertContent('హలో');
    key(' ');
    expect(editor.state.doc.child(0).textContent).toBe('హలో');
  });
  it('keeps lowercase scene-heading spellings intact for conversion in Telugu mode', () => {
    open({ type: 'doc', content: [block('sceneHeading')] });
    typingMode.language = 'te';
    editor.commands.insertContent('intha');
    expect(editor.state.doc.child(0).textContent).toBe('intha');
    key(' ');
    expect(editor.state.doc.child(0).textContent).toBe('ఇంథ');
  });
  it('still uppercases scene headings in English mode', () => {
    open({ type: 'doc', content: [block('sceneHeading')] });
    editor.commands.insertContent('int. house - night');
    expect(editor.state.doc.child(0).textContent).toBe('INT. HOUSE - NIGHT');
  });
});

 describe('English escape typing regression', () => {
  it.each(['##', '`'])('preserves phrases inside %s and resumes Telugu afterward', delimiter => {
    open({ type: 'doc', content: [block('action')] });
    typingMode.language = 'te';
    editor.commands.insertContent(delimiter + 'Hello');
    key(' ');
    expect(editor.state.doc.child(0).textContent).toBe(delimiter + 'Hello');
    editor.commands.insertContent(' world');
    key('!');
    expect(editor.state.doc.child(0).textContent).toBe(delimiter + 'Hello world');
    editor.commands.insertContent('!' + delimiter);
    key(' ');
    expect(editor.state.doc.child(0).textContent).toBe('Hello world!');
    editor.commands.insertContent(' halO');
    key(' ');
    expect(editor.state.doc.child(0).textContent).toBe('Hello world! హలో');
  });
  it.each(['##', '`'])('preserves an open %s escape on Enter', delimiter => {
    open({ type: 'doc', content: [block('action')] });
    typingMode.language = 'te';
    editor.commands.insertContent(delimiter + 'Hello');
    key('Enter');
    expect(editor.state.doc.child(0).textContent).toBe(delimiter + 'Hello');
    expect(editor.state.doc.childCount).toBe(2);
  });
 });
