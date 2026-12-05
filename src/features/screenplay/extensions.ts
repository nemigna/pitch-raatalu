import { Extension, Node, mergeAttributes } from '@tiptap/core';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { elementTypes, enterNext, tabNext, type ElementType } from './model';
import { findText } from './search';
import { transliterateTelugu, typingMode } from './transliterate';
import type { LayoutResult } from './layout';

export const screenplayNodes = ['action', ...elementTypes.filter(t => t !== 'action')].map(name => Node.create({
  name, group: 'block', content: 'inline*', defining: true,
  addAttributes() { return { id: { default: null, parseHTML: el => el.getAttribute('data-id'), renderHTML: attrs => ({ 'data-id': attrs.id }) } }; },
  parseHTML() { return name === 'action' ? [{ tag: 'p[data-type="action"]' }, { tag: 'p:not([data-type])' }, { tag: 'div:not([data-type])' }] : [{ tag: `p[data-type="${name}"]` }]; },
  renderHTML({ HTMLAttributes }) { return ['p', mergeAttributes(HTMLAttributes, { 'data-type': name, class: `script-block element-${name}` }), 0]; },
}));
// Keys that finish a word: pressing any of them transliterates the
// English-spelled word just before the cursor into Telugu script.
// The apostrophe is not a separator — primes are part of the scheme
// (t' → ట, th' → ఠ, s' → శ).
const wordSeparators = [' ', 'Enter', 'Tab', '.', ',', ';', ':', '?', '!', '(', ')', '[', ']', '{', '}', '"', '-', '/', '—'];

export const TeluguTransliteration = Extension.create({
  // Above ScreenplayKeys so a separator key (Enter, Tab, …) converts the
  // word first and then continues to the screenplay navigation handlers.
  name: 'teluguTransliteration', priority: 1001,
  addKeyboardShortcuts() {
    const convert = () => {
      if (typingMode.language !== 'te' || this.editor.view.composing) return false;
      const { $from, empty } = this.editor.state.selection;
      if (!empty || !$from.parent.isTextblock) return false;
      const prefix = $from.parent.textBetween(0, $from.parentOffset);
      // Read delimiters from the start of the block: a space or punctuation
      // inside an unfinished escape must not transliterate its English text.
      let delimiter: string | null = null;
      let escapeStart = 0;
      let closedStart = -1;
      let closedEnd = -1;
      for (let i = 0; i < prefix.length; i++) {
        const token = prefix.startsWith('##', i) ? '##' : prefix[i] === '`' ? '`' : null;
        if (!token) continue;
        if (!delimiter) {
          delimiter = token;
          escapeStart = i;
        } else if (token === delimiter) {
          delimiter = null;
          closedStart = escapeStart;
          closedEnd = i + token.length;
        }
        i += token.length - 1;
      }
      if (delimiter) return false;
      if (closedEnd === prefix.length) {
        const text = transliterateTelugu(prefix.slice(closedStart));
        this.editor.chain().insertContentAt({ from: $from.start() + closedStart, to: $from.pos }, { type: 'text', text }).run();
        return false;
      }
      const word = prefix.slice(Math.max(0, closedEnd)).match(/[a-zA-Z'~@^&#|$`]+$/);
      if (!word) return false;
      const telugu = transliterateTelugu(word[0]);
      if (telugu === word[0]) return false;
      this.editor.chain().insertContentAt({ from: $from.pos - word[0].length, to: $from.pos }, { type: 'text', text: telugu }).run();
      // Let the separator key still be handled normally after the conversion.
      return false;
    };
    return Object.fromEntries(wordSeparators.map(key => [key, convert]));
  },
});

export const ScreenplayKeys = Extension.create({
  name: 'screenplayKeys', priority: 1000,
  addKeyboardShortcuts() {
    const change = (type: ElementType) => this.editor.commands.setNode(type);
    return {
      ...Object.fromEntries(elementTypes.map((t, i) => [`Mod-${i+1}`, () => change(t)])),
      Tab: () => { if (this.editor.view.composing) return false; const type = this.editor.state.selection.$from.parent.type.name as ElementType; return change(tabNext[type] ?? 'action'); },
      'Shift-Tab': () => { if (this.editor.view.composing) return false; const type = this.editor.state.selection.$from.parent.type.name as ElementType; return change(elementTypes[(elementTypes.indexOf(type) + 6) % 7]); },
      'Mod-Escape': () => { document.querySelector<HTMLSelectElement>('#element-type')?.focus(); return true; },
      Enter: () => {
        if (this.editor.view.composing) return false;
        const { $from, empty } = this.editor.state.selection, type = $from.parent.type.name as ElementType;
        if (!$from.parent.content.size && type !== 'action') return change('action');
        const atEnd = empty && $from.parentOffset === $from.parent.content.size;
        return this.editor.chain().splitBlock().setNode(atEnd ? enterNext[type] ?? 'action' : type).run();
      },
    };
  },
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [new Plugin({
      key: new PluginKey('screenplayNormalize'),
      appendTransaction(transactions, _old, state) {
        if (!transactions.some(t => t.docChanged || t.getMeta('normalize')) || editor.view.composing) return null;
        const tr = state.tr; const seen = new Set<string>();
        state.doc.descendants((node, pos) => {
          if (!node.isTextblock) return;
          if (!node.attrs.id || seen.has(node.attrs.id)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, id: crypto.randomUUID() });
          seen.add(tr.doc.nodeAt(pos)?.attrs.id);
          // Keep English spellings as typed while Telugu transliteration is
          // on — capitals carry meaning there (A → ఆ, K → ఖ) — and let the
          // usual uppercase screenplay styling resume in English mode.
          if (['sceneHeading','character','transition','shot'].includes(node.type.name) && typingMode.language !== 'te') node.descendants((child, offset) => {
            if (child.isText && /[a-z]/.test(child.text!)) tr.replaceWith(pos + 1 + offset, pos + 1 + offset + child.nodeSize, state.schema.text(child.text!.replace(/[a-z]/g, c => c.toUpperCase()), child.marks));
          });
          return false;
        });
        return tr.docChanged ? tr : null;
      },
      props: {
        handleDOMEvents: { compositionend: () => { setTimeout(() => { if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta('normalize', true)); }, 0); return false; } },
      },
    })];
  },
});
export type SearchState = { query: string; caseSensitive: boolean; wholeWord: boolean; current: number; matches: {from:number;to:number}[] };
export const searchKey = new PluginKey<SearchState>('screenplaySearch');
export const SearchHighlight = Extension.create({
  name: 'searchHighlight',
  addProseMirrorPlugins() { return [new Plugin<SearchState>({
    key: searchKey,
    state: { init: () => ({ query: '', caseSensitive: false, wholeWord: false, current: 0, matches: [] }), apply(tr, previous) {
      const settings = tr.getMeta(searchKey); if (!settings && !tr.docChanged) return previous;
      const next = { ...previous, ...settings, matches: [] as SearchState['matches'] };
      if (next.query) tr.doc.descendants((node, pos) => {
        if (!node.isTextblock) return;
        findText(node.textBetween(0, node.content.size, '', '\n'), next.query, next.caseSensitive, next.wholeWord).forEach(m => next.matches.push({ from: pos + 1 + m.from, to: pos + 1 + m.to })); return false;
      });
      next.current = Math.max(0, Math.min(next.current, next.matches.length - 1)); return next;
    } },
    props: { decorations(state) { const search = searchKey.getState(state)!; return DecorationSet.create(state.doc, search.matches.map((m, i) => Decoration.inline(m.from, m.to, { class: i === search.current ? 'search-match current' : 'search-match' }))); } },
  })]; },
});
export const paginationKey = new PluginKey<LayoutResult | null>('screenplayPages');
export const Pagination = Extension.create({
  name: 'screenplayPages',
  addProseMirrorPlugins() { return [new Plugin<LayoutResult | null>({
    key: paginationKey,
    state: { init: () => null, apply(tr, value) {
      if (tr.getMeta(paginationKey)) return tr.getMeta(paginationKey);
      // Keep existing gaps mapped through typing until the deferred measurement completes.
      if (tr.docChanged && value) return { ...value, breaks: value.breaks.map(b => ({ ...b, pos: tr.mapping.map(b.pos, -1) })).filter(b => b.pos > 0 && b.pos < tr.doc.content.size) };
      return value;
    } },
    props: { decorations(state) {
      const layout = paginationKey.getState(state); if (!layout) return null;
      return DecorationSet.create(state.doc, layout.breaks.map(b => Decoration.widget(b.pos, () => {
        const gap = document.createElement(b.inside ? 'span' : 'div'); gap.className = `page-break ${b.inside ? 'inside' : ''}`; gap.contentEditable = 'false'; gap.setAttribute('aria-hidden', 'true');
        gap.style.height = `${b.gap + b.trailingSpace + (b.continued ? 44 : 0)}px`; gap.style.setProperty('--block-indent', `${b.inside ? b.indent : 0}px`);
        const rule = document.createElement('span'); rule.className = 'page-separator'; rule.style.top = `${b.gap + b.trailingSpace - 96 - 24}px`; gap.append(rule);
        const page = document.createElement('span'); page.className = 'live-page-number'; page.textContent = `${b.page}.`; page.style.top = `${b.gap + b.trailingSpace - 58}px`; gap.append(page);
        if (b.more) { const more = document.createElement('span'); more.className = 'more-marker'; more.textContent = '(MORE)'; more.style.top = '0px'; gap.append(more); }
        if (b.continued) { const cue = document.createElement('span'); cue.className = 'continued-marker'; cue.textContent = b.continued; gap.append(cue); }
        return gap;
      }, { side: -1, key: `page-${b.page}-${b.pos}`, ignoreSelection: true })));
    } },
  })]; },
});
export function jumpToId(editor: import('@tiptap/core').Editor, id: string) {
  let target = -1; editor.state.doc.descendants((node, pos) => { if (node.attrs.id === id) target = pos + 1; });
  if (target < 0) return;
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, target)).scrollIntoView()); editor.view.focus();
  const dom = editor.view.dom.querySelector(`[data-id="${CSS.escape(id)}"]`); dom?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
