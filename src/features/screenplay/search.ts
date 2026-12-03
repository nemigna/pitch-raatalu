export type Match = { from: number; to: number };
export function findText(text: string, query: string, caseSensitive = false, wholeWord = false): Match[] {
  if (!query) return [];
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, caseSensitive ? 'gu' : 'giu');
  const word = /[\p{L}\p{M}\p{N}_\u200c\u200d]/u;
  const matches: Match[] = [];
  for (const match of text.matchAll(regex)) {
    const from = match.index, to = from + match[0].length;
    const before = [...text.slice(0, from)].at(-1) ?? '';
    const after = [...text.slice(to)][0] ?? '';
    if (!wholeWord || (!word.test(before) && !word.test(after))) matches.push({ from, to });
  }
  return matches;
}
