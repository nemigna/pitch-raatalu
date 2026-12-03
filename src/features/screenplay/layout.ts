import { blockText, type ScriptBlock, type ScriptDocument, type ScriptSettings, type Inline } from './model';

export const dimensions = (paper: ScriptSettings['paperSize']) => paper === 'a4' ? { width: 793.7, height: 1122.5, left: 144, right: 96, top: 96, bottom: 96 } : { width: 816, height: 1056, left: 144, right: 96, top: 96, bottom: 96 };
export const lineHeight = 22;
export const spacing = (type: string) => ({ before: ['sceneHeading','shot'].includes(type) ? 16 : type === 'character' ? 10 : 0, after: ['action','dialogue','transition','sceneHeading','shot'].includes(type) ? 12 : 0 });
export const indent = (type: string) => type === 'character' ? 211.2 : type === 'dialogue' ? 96 : type === 'parenthetical' ? 153.6 : 0;
export const blockWidth = (type: string, width: number) => type === 'dialogue' ? Math.min(336, width - 96) : type === 'parenthetical' ? Math.min(278.4, width - 153.6) : width - indent(type);
export type Fragment = { block: ScriptBlock; from: number; to: number; continued: boolean; more: boolean; character?: string; sceneNumber?: number; before: number; after: number; height: number };
export type LayoutPage = { fragments: Fragment[]; used: number };
export type PageBreak = { pos: number; gap: number; page: number; more: boolean; continued?: string; inside: boolean; indent: number; trailingSpace: number };
export type LayoutResult = { pages: LayoutPage[]; breaks: PageBreak[]; blockPages: Record<string, number> };
export function sliceInline(content: Inline[] | undefined, from: number, to: number): Inline[] {
  let offset = 0; const result: Inline[] = [];
  for (const n of content ?? []) {
    const len = n.type === 'hardBreak' ? 1 : n.text.length;
    const start = Math.max(0, from - offset), end = Math.min(len, to - offset);
    if (end > start) result.push(n.type === 'hardBreak' ? n : { ...n, text: n.text.slice(start, end) });
    offset += len;
  }
  return result;
}
export function renderInline(parent: HTMLElement, content?: Inline[]) {
  for (const n of content ?? []) {
    if (n.type === 'hardBreak') { parent.append(document.createTextNode('\n')); continue; }
    let el: HTMLElement = document.createElement('span'); el.textContent = n.text;
    for (const m of n.marks ?? []) { const wrap = document.createElement(m.type === 'bold' ? 'strong' : m.type === 'italic' ? 'em' : 'u'); wrap.append(el); el = wrap; }
    parent.append(el);
  }
}
type MeasuredLine = { from: number; to: number };
const lineCache = new Map<string, MeasuredLine[]>();
function measureLines(b: ScriptBlock, width: number, container: HTMLElement): MeasuredLine[] {
  const key = JSON.stringify([b.type, b.content, width]); const cached = lineCache.get(key); if (cached) return cached;
  const el = document.createElement('div'); el.className = `measure-block element-${b.type}`; el.style.width = `${blockWidth(b.type, width)}px`;
  renderInline(el, b.content);
  if (b.content?.at(-1)?.type === 'hardBreak') el.append(document.createTextNode('\u200b'));
  container.append(el);
  const lines: { from: number; to: number; y: number }[] = []; let offset = 0;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const range = document.createRange(); let textNode: Node | null;
  while ((textNode = walker.nextNode())) {
    const value = textNode.textContent ?? ''; const boundaries = [...new Intl.Segmenter('te', { granularity: 'grapheme' }).segment(value)].map(s => s.index); boundaries.push(value.length);
    let start = 0;
    const yAt = (i: number) => { range.setStart(textNode!, boundaries[i]); range.setEnd(textNode!, boundaries[i+1]); return range.getBoundingClientRect().top; };
    while (start < boundaries.length - 1) {
      const y = yAt(start); let low = start, high = boundaries.length - 2;
      while (low < high) { const mid = Math.ceil((low + high) / 2); if (Math.abs(yAt(mid) - y) < 2) low = mid; else high = mid - 1; }
      const from = offset + boundaries[start], to = offset + boundaries[low + 1]; const last = lines.at(-1);
      if (last && Math.abs(last.y - y) < 2) last.to = to; else lines.push({ from, to, y });
      start = low + 1;
    }
    offset += value.length;
  }
  el.remove();
  const length = blockText(b).length;
  const result = lines.length ? lines.map(({ from, to }) => ({ from: Math.min(from, length), to: Math.min(to, length) })) : [{ from: 0, to: 0 }];
  if (lineCache.size > 4000) lineCache.clear(); lineCache.set(key, result); return result;
}
/** Browser-measured page map. Never changes the canonical document or editor selection. */
export function paginate(doc: ScriptDocument, settings: ScriptSettings): LayoutResult {
  const size = dimensions(settings.paperSize), capacity = size.height - size.top - size.bottom, width = size.width - size.left - size.right;
  const measure = document.createElement('div'); measure.className = 'layout-measure'; document.body.append(measure);
  try {
    const measured = doc.content.map(b => measureLines(b, width, measure));
    const pages: LayoutPage[] = [{ fragments: [], used: 0 }], breaks: PageBreak[] = [], blockPages: Record<string, number> = {};
    let pos = 0, speaker = '', scene = 0;
    const current = () => pages[pages.length - 1];
    const newPage = (at: number, inside: boolean, type: string, more: boolean, continued?: string, trailingSpace = 0) => {
      breaks.push({ pos: at, gap: capacity - current().used + size.bottom + 24 + size.top, page: pages.length + 1, more, continued, inside, indent: indent(type), trailingSpace });
      pages.push({ fragments: [], used: continued ? lineHeight * 2 : 0 });
    };
    doc.content.forEach((b, index) => {
      const lines = measured[index], space = spacing(b.type);
      if (b.type === 'character') speaker = blockText(b);
      if (b.type === 'sceneHeading') { scene++; speaker = ''; }
      // Keep scene headings, character cues and parentheticals with the following text.
      let keep = 0;
      if (['sceneHeading','character','parenthetical','shot'].includes(b.type)) {
        for (let j = index + 1; j < Math.min(index + 4, doc.content.length); j++) {
          const next = doc.content[j], s = spacing(next.type);
          keep += s.before + Math.min(measured[j].length, 2) * lineHeight + s.after;
          if (!['character','parenthetical'].includes(next.type)) break;
        }
      }
      const total = space.before + lines.length * lineHeight + space.after;
      if (current().used > 0 && total + keep <= capacity && current().used + total + keep > capacity) newPage(pos, false, b.type, false);
      else if (current().used > 0 && current().used + space.before + Math.min(2,lines.length) * lineHeight + space.after > capacity) newPage(pos, false, b.type, false);
      blockPages[b.attrs.id] = pages.length;
      let start = 0;
      while (start < lines.length) {
        const continued = start > 0;
        const before = continued ? 0 : space.before;
        const room = capacity - current().used - before - space.after;
        let count = Math.max(1, Math.floor(room / lineHeight));
        let more = start + count < lines.length;
        if (more && b.type === 'dialogue') count = Math.max(1, count - 1);
        count = Math.min(count, lines.length - start); more = start + count < lines.length;
        const after = more && b.type === 'dialogue' ? lineHeight : space.after;
        const height = before + count * lineHeight + after;
        current().fragments.push({ block: b, from: lines[start].from, to: lines[start + count - 1].to, continued, more, character: speaker, sceneNumber: b.type === 'sceneHeading' ? scene : undefined, before, after, height });
        current().used += height; start += count;
        if (start < lines.length) newPage(pos + 1 + lines[start].from, true, b.type, b.type === 'dialogue', b.type === 'dialogue' && speaker ? `${speaker} (CONT’D)` : undefined, after);
      }
      pos += blockText(b).length + 2;
    });
    return { pages, breaks, blockPages };
  } finally { measure.remove(); }
}
