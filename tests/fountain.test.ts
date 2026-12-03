import { describe, it, expect } from 'vitest';
import { parseFountain, exportFountain, parseInline } from '@/features/screenplay/fountain';
import { block, blockText, defaultTitlePage, documentSchema } from '@/features/screenplay/model';
describe('Fountain adapter',()=>{
  it('round trips forced mixed-language screenplay elements and title metadata',()=>{
    const document={type:'doc' as const,content:[block('sceneHeading','EXT. RIVER - DAY'),block('action','The river is quiet.\nA boat approaches.'),block('character','వంశీ'),block('parenthetical','(నెమ్మదిగా)'),block('dialogue','ఎవరు?\nWho is there?'),block('transition','CUT TO:'),block('shot','CLOSE ON THE BOAT')]};
    const titlePage={...defaultTitlePage('నది'),author:'Surya',contact:'First line\nSecond line'};
    const result=parseFountain(exportFountain(document,titlePage));
    expect(result.titlePage).toEqual(titlePage);expect(result.warnings).toEqual([]);
    expect(result.document.content.map(b=>[b.type,blockText(b)])).toEqual(document.content.map(b=>[b.type,blockText(b)]));expect(documentSchema.safeParse(result.document).success).toBe(true);
  });
  it('preserves bold, italic, underline, hard breaks and literal special characters',()=>{
    const action={...block('action'),content:parseInline('A **bold** _underlined_ and *italic* word.\nLiteral \\*star\\* and \\_underscore\\_.')};
    const result=parseFountain(exportFountain({type:'doc',content:[action]},defaultTitlePage('Test')));
    expect(result.document.content[0].content).toEqual(action.content);
  });
  it('warns and keeps unsupported raw content',()=>{
    const source='# ACT ONE\n\n[[a note]]\n\n/* hidden material */\n\n> CENTERED <';const result=parseFountain(source);expect(result.warnings.length).toBeGreaterThan(0);
    for(const text of ['# ACT ONE','[[a note]]','/* hidden material */','> CENTERED <'])expect(result.document.content.map(blockText).join('\n')).toContain(text);
  });
  it('parses conventional character and dialogue flow',()=>{const result=parseFountain('INT. HOUSE - DAY\n\nKIRAN\nHello.\n(quietly)\nAre you there?');expect(result.document.content.map(b=>b.type)).toEqual(['sceneHeading','character','dialogue','parenthetical','dialogue']);});
  it('keeps potentially malicious HTML as literal text',()=>{const result=parseFountain('!<script>alert(1)</script>');expect(blockText(result.document.content[0])).toBe('<script>alert(1)</script>');});
});
