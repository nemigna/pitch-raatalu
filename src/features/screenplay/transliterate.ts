// Phonetic Telugu transliteration following the lekhini.org scheme
// (https://lekhini.org/help.html): you type Telugu with English spellings
// and it converts to Telugu script. Capital letters mark long vowels
// (A → ఆ) and aspirated or retroflex consonants (K → ఖ, T → ట, N → ణ).
//
// Notable conventions from lekhini's table:
//   M → ం (anusvara), @m / @M → ఁ (అరసున్న), @h → ః (visarga)
//   n, m before another consonant become ం automatically (vamsi → వంసి);
//   typing & between two consonants forces the conjunct instead
//   (aamlam → ఆంలం, aam&lam → ఆమ్లం); a word-final m becomes ం (gatam → గతం).
//   ^ forces హలంత్ (vad^dha → వద్ధ).
//   ##word## or `word` keeps the enclosed text in English.
//   Prime suffixes select alternates: a' → ఆ, th' → ఠ, s' → శ, r' → ఋ, …
//   ~ tokens: ~l → ఌ, ~L → ౡ, ~c → ౘ, ~j → ౙ, ~n → ఞ, ~m → ఙ, ~r → ఱ,
//   ~| → ।, ~|| → ॥, $$ → ₹.

// Mutable writing-language flag shared with the editor extensions.
// ScriptCanvas keeps it in sync with the toolbar language toggle.
export const typingMode = { language: 'en' };

const VIRAMA = '్'; // హలంత్ — strips the inherent vowel
const ANUSVARA = 'ం';

// key → independent vowel / vowel sign (maatra) pair
const VOWELS: Record<string, [string, string]> = {
  aa: ['ఆ', 'ా'], A: ['ఆ', 'ా'], "a'": ['ఆ', 'ా'],
  ii: ['ఈ', 'ీ'], I: ['ఈ', 'ీ'], ee: ['ఈ', 'ీ'], ia: ['ఈ', 'ీ'], "i'": ['ఈ', 'ీ'],
  uu: ['ఊ', 'ూ'], U: ['ఊ', 'ూ'], oo: ['ఊ', 'ూ'], "u'": ['ఊ', 'ూ'],
  E: ['ఏ', 'ే'], ea: ['ఏ', 'ే'], ae: ['ఏ', 'ే'], "e'": ['ఏ', 'ే'],
  ai: ['ఐ', 'ై'],
  O: ['ఓ', 'ో'], oa: ['ఓ', 'ో'], oe: ['ఓ', 'ో'], "o'": ['ఓ', 'ో'],
  ou: ['ఔ', 'ౌ'], au: ['ఔ', 'ౌ'],
  R: ['ఋ', 'ృ'], "r'": ['ఋ', 'ృ'], Ru: ['ౠ', 'ౄ'],
  '~l': ['ఌ', 'ౢ'], '~L': ['ౡ', 'ౣ'],
  a: ['అ', ''], i: ['ఇ', 'ి'], u: ['ఉ', 'ు'], e: ['ఎ', 'ె'], o: ['ఒ', 'ొ'],
};

// key → base consonant (with the inherent vowel 'a')
const CONSONANTS: Record<string, string> = {
  ksh: 'క్ష', x: 'క్ష',
  kh: 'ఖ', K: 'ఖ', k: 'క',
  gh: 'ఘ', G: 'ఘ', g: 'గ',
  ch: 'చ', c: 'చ', Ch: 'ఛ', C: 'ఛ', '~c': 'ౘ',
  jh: 'ఝ', J: 'ఝ', j: 'జ', '~j': 'ౙ',
  '~n': 'ఞ', '~m': 'ఙ',
  Th: 'ఠ', "t'h": 'ఠ', "th'": 'ఠ', T: 'ట', "t'": 'ట',
  Dh: 'ఢ', "d'h": 'ఢ', "dh'": 'ఢ', D: 'డ', "d'": 'డ',
  th: 'థ', t: 'త',
  dh: 'ధ', d: 'ద',
  N: 'ణ', "n'": 'ణ', n: 'న',
  ph: 'ఫ', P: 'ఫ', f: 'ఫ', p: 'ప',
  bh: 'భ', B: 'భ', b: 'బ',
  m: 'మ', y: 'య', r: 'ర', '~r': 'ఱ',
  l: 'ల', L: 'ళ', lh: 'ళ', "l'": 'ళ',
  v: 'వ', w: 'వ',
  S: 'శ', "s'": 'శ', sh: 'ష', s: 'స',
  h: 'హ',
};

// Standalone signs appended where typed.
const SIGNS: Record<string, string> = { M: ANUSVARA, '@m': 'ఁ', '@M': 'ఁ', '@h': 'ః' };

// Standalone symbols.
const SYMBOLS: Record<string, string> = { '$$': '₹', '~|': '।', '~||': '॥' };

// Longest keys first so 'ksh' wins over 'k', 'aa' over 'a', '~||' over '~|', etc.
const VOWEL_KEYS = Object.keys(VOWELS).sort((a, b) => b.length - a.length);
const CONSONANT_KEYS = Object.keys(CONSONANTS).sort((a, b) => b.length - a.length);
const ALL_KEYS = [...VOWEL_KEYS, ...CONSONANT_KEYS, ...Object.keys(SIGNS), ...Object.keys(SYMBOLS), '^'].sort((a, b) => b.length - a.length);

function matchKey(text: string, index: number, keys: string[]): string | null {
  for (const key of keys) if (text.startsWith(key, index)) return key;
  return null;
}

function transliterateSegment(text: string): string {
  let output = '';
  let i = 0;
  while (i < text.length) {
    const key = matchKey(text, i, ALL_KEYS);
    if (!key) {
      output += text[i];
      i += 1;
      continue;
    }
    if (key === '^') {
      output += VIRAMA;
      i += 1;
      continue;
    }
    if (SIGNS[key]) {
      output += SIGNS[key];
      i += key.length;
      continue;
    }
    if (SYMBOLS[key]) {
      output += SYMBOLS[key];
      i += key.length;
      continue;
    }
    if (VOWELS[key]) {
      output += VOWELS[key][0];
      i += key.length;
      continue;
    }
    // Consonant.
    const base = CONSONANTS[key];
    const next = i + key.length;
    // & forces a conjunct with the following consonant (aam&lam → ఆమ్లం);
    // ^ forces హలంత్ even before a vowel (vad^dha → వద్ధ).
    if (text[next] === '&' || text[next] === '^') {
      output += base + VIRAMA;
      i = next + 1;
      continue;
    }
    const vowel = matchKey(text, next, VOWEL_KEYS);
    if (vowel) {
      output += base + VOWELS[vowel][1];
      i = next + vowel.length;
      continue;
    }
    if (key === 'n' || key === 'm') {
      // n/m before another consonant become anusvara (vamsi → వంసి);
      // geminates stay conjuncts (unnAru → ఉన్నారు, mammu → మమ్ము).
      const following = matchKey(text, next, CONSONANT_KEYS);
      // m also becomes anusvara at a word boundary (gatam → గతం).
      if (key === 'm' && !(following && CONSONANTS[following] === base)) {
        output += ANUSVARA;
        i = next;
        continue;
      }
      if (key === 'n' && following && CONSONANTS[following] !== base) {
        output += ANUSVARA;
        i = next;
        continue;
      }
    }
    output += base + VIRAMA;
    i = next;
  }
  return output;
}

// Transliterate a single word of English spellings into Telugu script.
// ##…## or `…` escapes keep the enclosed text in English. Anything else
// that is not part of the scheme passes through untouched, so already-
// Telugu text, digits and punctuation are preserved.
export function transliterateTelugu(text: string): string {
  const parts = text.split(/(##[^#\n]*##|`[^`\n]*`)/);
  return parts.map(part => {
    if (part.startsWith('##') && part.endsWith('##') && part.length >= 4) return part.slice(2, -2);
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) return part.slice(1, -1);
    return transliterateSegment(part);
  }).join('');
}
