import { z } from 'zod';

export const elementTypes = ['sceneHeading', 'action', 'character', 'dialogue', 'parenthetical', 'transition', 'shot'] as const;
export type ElementType = typeof elementTypes[number];
export const elementLabels: Record<ElementType, string> = { sceneHeading: 'Scene Heading', action: 'Action', character: 'Character', dialogue: 'Dialogue', parenthetical: 'Parenthetical', transition: 'Transition', shot: 'Shot' };
export const enterNext: Record<ElementType, ElementType> = { sceneHeading: 'action', action: 'action', character: 'dialogue', dialogue: 'action', parenthetical: 'dialogue', transition: 'sceneHeading', shot: 'action' };
export const tabNext: Record<ElementType, ElementType> = { sceneHeading: 'action', action: 'character', character: 'parenthetical', dialogue: 'character', parenthetical: 'dialogue', transition: 'sceneHeading', shot: 'action' };
const inlineSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), text: z.string().min(1), marks: z.array(z.object({ type: z.enum(['bold','italic','underline']) }).strict()).max(3).optional() }).strict(),
  z.object({ type: z.literal('hardBreak') }).strict(),
]);
export const blockSchema = z.object({ type: z.enum(elementTypes), attrs: z.object({ id: z.uuid() }).strict(), content: z.array(inlineSchema).optional() }).strict();
export const documentSchema = z.object({ type: z.literal('doc'), content: z.array(blockSchema).min(1).max(20000) }).strict().refine(doc => new Set(doc.content.map(b => b.attrs.id)).size === doc.content.length, 'Each block must have a unique ID.');
export type ScriptDocument = z.infer<typeof documentSchema>;
export type ScriptBlock = ScriptDocument['content'][number];
export type Inline = z.infer<typeof inlineSchema>;
export const titlePageSchema = z.object({ title: z.string().max(250), author: z.string().max(500).default(''), credit: z.string().max(500).default('Written by'), basedOn: z.string().max(1000).default(''), draft: z.string().max(250).default(''), date: z.string().max(250).default(''), contact: z.string().max(2000).default(''), copyright: z.string().max(500).default('') }).strict();
export const settingsSchema = z.object({ paperSize: z.enum(['letter','a4']).default('letter'), includeTitlePage: z.boolean().default(true), pageNumbers: z.boolean().default(true), sceneNumbers: z.boolean().default(true) }).strict();
export type TitlePage = z.infer<typeof titlePageSchema>;
export type ScriptSettings = z.infer<typeof settingsSchema>;
export const defaultSettings: ScriptSettings = { paperSize: 'letter', includeTitlePage: true, pageNumbers: true, sceneNumbers: true };
export const defaultTitlePage = (title: string): TitlePage => ({ title, author: '', credit: 'Written by', basedOn: '', draft: '', date: '', contact: '', copyright: '' });
export const block = (type: ElementType, text = ''): ScriptBlock => ({ type, attrs: { id: crypto.randomUUID() }, ...(text ? { content: text.split('\n').flatMap((line, i): Inline[] => [...(i ? [{ type: 'hardBreak' as const }] : []), ...(line ? [{ type: 'text' as const, text: line }] : [])]) } : {}) });
export const blankDocument = (): ScriptDocument => ({ type: 'doc', content: [block('sceneHeading')] });
export const blockText = (b: ScriptBlock) => b.content?.map(n => n.type === 'hardBreak' ? '\n' : n.text).join('') ?? '';
export const documentText = (d: ScriptDocument) => d.content.map(blockText).join('\n');
export function indexes(doc: ScriptDocument) {
  const scenes = doc.content.filter(b => b.type === 'sceneHeading').map((b, i) => ({ id: b.attrs.id, title: blockText(b), number: i + 1 }));
  const characters = new Map<string, { name: string; count: number; ids: string[] }>();
  const locations = new Map<string, { name: string; count: number; ids: string[] }>();
  for (const b of doc.content) {
    let name = blockText(b).trim();
    const map = b.type === 'character' ? characters : b.type === 'sceneHeading' ? locations : null;
    if (!map || !name) continue;
    if (b.type === 'character') name = name.replace(/\s*\((?:V\.?O\.?|O\.?S\.?|CONT['’]?D)\)\s*$/iu, '').trim();
    else name = name.replace(/^(?:INT\.?\s*\/\s*EXT\.?|INT\.?|EXT\.?|I\.?\/E\.?)\s*/iu, '').replace(/\s+[-–—]\s+[^-–—]+$/u, '').trim();
    if (!name) continue;
    const key = name.normalize('NFC').toLocaleUpperCase();
    const item = map.get(key) ?? { name, count: 0, ids: [] }; item.count++; item.ids.push(b.attrs.id); map.set(key, item);
  }
  return { scenes, characters: [...characters.values()], locations: [...locations.values()] };
}
export function wordCount(doc: ScriptDocument) {
  const segmenter = new Intl.Segmenter('te', { granularity: 'word' });
  return [...segmenter.segment(documentText(doc))].filter(s => s.isWordLike).length;
}
export type Screenplay = { id: string; title: string; document: ScriptDocument; titlePage: TitlePage; settings: ScriptSettings; revision: number; createdAt: string; updatedAt: string; sceneCount: number; pageCount: number | null };
export type ScreenplayMeta = Omit<Screenplay, 'document' | 'titlePage' | 'settings'>;
export const createSchema = z.object({ title: z.string().trim().min(1).max(250).default('Untitled Screenplay'), document: documentSchema.optional(), titlePage: titlePageSchema.optional(), settings: settingsSchema.optional() }).strict();
export const saveSchema = z.object({ baseRevision: z.number().int().nonnegative(), title: z.string().trim().min(1).max(250).optional(), document: documentSchema.optional(), titlePage: titlePageSchema.optional(), settings: settingsSchema.optional(), pageCount: z.number().int().min(1).max(10000).nullable().optional() }).strict();
