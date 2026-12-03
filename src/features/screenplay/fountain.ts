import { block, blockText, defaultTitlePage, type ScriptDocument, type Inline, type ScriptBlock, type TitlePage } from './model';

const fields: Record<string, keyof TitlePage> = { title: 'title', author: 'author', authors: 'author', credit: 'credit', source: 'basedOn', draft: 'draft', 'draft date': 'date', contact: 'contact', copyright: 'copyright' };
const fieldNames: Record<keyof TitlePage, string> = { title: 'Title', author: 'Author', credit: 'Credit', basedOn: 'Source', draft: 'Draft', date: 'Draft date', contact: 'Contact', copyright: 'Copyright' };
export function parseInline(text: string): Inline[] {
  const output: Inline[] = []; const active = new Set<'bold' | 'italic' | 'underline'>(); let buffer = '';
  const flush = () => { if (buffer) { output.push({ type: 'text', text: buffer, ...(active.size ? { marks: [...active].map(type => ({ type })) } : {}) }); buffer = ''; } };
  for (let i = 0; i < text.length;) {
    if (text[i] === '\\' && /[\\*_]/.test(text[i+1] ?? '')) { buffer += text[i+1]; i += 2; continue; }
    if (text[i] === '\n') { flush(); output.push({ type: 'hardBreak' }); i++; continue; }
    let token = '', types: ('bold'|'italic'|'underline')[] = [];
    if (text.startsWith('***', i)) { token = '***'; types = ['bold','italic']; }
    else if (text.startsWith('**', i)) { token = '**'; types = ['bold']; }
    else if (text[i] === '*') { token = '*'; types = ['italic']; }
    else if (text[i] === '_') { token = '_'; types = ['underline']; }
    if (token && (types.every(t => active.has(t)) || text.indexOf(token, i + token.length) >= 0)) {
      flush(); types.forEach(t => active.has(t) ? active.delete(t) : active.add(t)); i += token.length;
    } else { buffer += text[i++]; }
  }
  flush(); return output;
}
export function serializeInline(b: ScriptBlock) {
  return (b.content ?? []).map(n => {
    if (n.type === 'hardBreak') return '\n';
    let text = n.text.replace(/[\\*_]/g, '\\$&');
    const marks = new Set(n.marks?.map(m => m.type));
    if (marks.has('italic')) text = `*${text}*`;
    if (marks.has('bold')) text = `**${text}**`;
    if (marks.has('underline')) text = `_${text}_`;
    return text;
  }).join('');
}
export function parseFountain(source: string) {
  const lines = source.replace(/^\uFEFF/u, '').replace(/\r\n?/g, '\n').split('\n');
  const titlePage = defaultTitlePage('Untitled Screenplay'); const warnings = new Set<string>(); const content: ScriptBlock[] = [];
  let i = 0;
  if (/^(Title|Credit|Author|Authors|Source|Draft|Draft date|Contact|Copyright):/i.test(lines[0] ?? '')) {
    let field: keyof TitlePage | undefined;
    while (i < lines.length && lines[i].trim()) {
      const match = lines[i].match(/^([\w ]+):\s*(.*)$/);
      if (match && fields[match[1].toLowerCase()]) { field = fields[match[1].toLowerCase()]; titlePage[field] = match[2]; }
      else if (field && /^\s+/.test(lines[i])) titlePage[field] += (titlePage[field] ? '\n' : '') + lines[i].trim();
      else { warnings.add('Unrecognized title metadata is retained as action text.'); content.push(block('action', lines[i])); }
      i++;
    }
  }
  let inDialogue = false;
  while (i < lines.length) {
    const raw = lines[i], line = raw.trim();
    if (!line) { inDialogue = false; i++; continue; }
    let type: ScriptBlock['type'] = 'action', text = raw, preserveRaw = false;
    if (line === '[[pitch-raatalu:shot]]') {
      i++; text = (lines[i] ?? '').replace(/^!/, ''); type = 'shot';
    } else if (/^(?:#|=|\[\[|\/\*|\*\/|~)/.test(line) || /\^$/.test(line) || /^>.*<$/.test(line)) {
      warnings.add('Unsupported Fountain constructs are retained verbatim as action text (sections, notes, dual dialogue, lyrics or centered text).');
      type = 'action'; inDialogue = false; preserveRaw = true;
    } else if (/^\.(?!\.)/.test(line) || /^(?:INT\.?\/EXT\.?|INT\.?|EXT\.?|EST\.?|I\.?\/E\.?)\s/i.test(line)) { type = 'sceneHeading'; text = line.startsWith('.') ? line.slice(1) : line; inDialogue = false; }
    else if (line.startsWith('!')) { type = 'action'; text = raw.replace(/^(\s*)!/, '$1'); inDialogue = false; }
    else if (line.startsWith('>') || /^(?:[A-Z ]+TO:|FADE OUT\.|FADE IN:)$/u.test(line)) { type = 'transition'; text = line.replace(/^>\s?/, ''); inDialogue = false; }
    else if (line.startsWith('@') || (!inDialogue && /[A-Z]/.test(line) && line === line.toUpperCase() && line.length < 100 && !!lines[i + 1]?.trim())) { type = 'character'; text = line.replace(/^@/, ''); inDialogue = true; }
    else if (inDialogue && /^\(.*\)$/.test(line)) { type = 'parenthetical'; text = line; }
    else if (inDialogue) { type = 'dialogue'; }
    if (type === 'action' || type === 'dialogue') {
      while (i + 1 < lines.length && lines[i+1].trim() && !/^[!@>.#=~]|^\[\[|^\/\*|^\*\/|^\(/.test(lines[i+1].trim()) && !/^(INT\.?|EXT\.?)\s/i.test(lines[i+1].trim())) text += '\n' + lines[++i];
    }
    content.push(preserveRaw ? block(type, text) : { ...block(type), content: parseInline(text) }); i++;
  }
  if (!content.length) content.push(block('sceneHeading'));
  return { document: { type: 'doc' as const, content }, titlePage, warnings: [...warnings] };
}
export function exportFountain(document: ScriptDocument, titlePage: TitlePage) {
  const title = Object.entries(titlePage).filter(([,value]) => value).map(([key,value]) => `${fieldNames[key as keyof TitlePage]}: ${value.replace(/\n/g, '\n    ')}`).join('\n');
  let body = '', previous = '';
  for (const b of document.content) {
    const text = serializeInline(b);
    const dialogueFlow = ['dialogue','parenthetical'].includes(b.type) && ['character','dialogue','parenthetical'].includes(previous);
    body += body ? dialogueFlow ? '\n' : '\n\n' : '';
    if (b.type === 'sceneHeading') body += '.' + text;
    else if (b.type === 'character') body += '@' + text;
    else if (b.type === 'transition') body += '>' + text;
    else if (b.type === 'shot') body += '[[pitch-raatalu:shot]]\n!' + text;
    else if (b.type === 'action') body += '!' + text;
    else body += text;
    previous = b.type;
  }
  return title + '\n\n' + body + '\n';
}
export function exportWarnings(document: ScriptDocument) {
  const warnings: string[] = [];
  if (document.content.some(b => b.type === 'shot')) warnings.push('Fountain has no Shot element. Shots use a Pitch Raatalu note plus forced action; other apps will show them as action.');
  if (document.content.some(b => b.type === 'parenthetical' && !/^\(.*\)$/s.test(blockText(b)))) warnings.push('Parentheticals without parentheses may be read as dialogue by other Fountain apps.');
  return warnings;
}
export function downloadText(name: string, text: string, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
