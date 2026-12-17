// Text helpers for house manual search: turn Confluence storage format into
// sections, then score sections against a question. No AI here. Rovo writes the
// reply from the passages we return.

export interface Passage {
  heading: string;
  text: string;
  score: number;
  directHits: number;
  directTotal: number;
}

const STOP = new Set(
  ('a an the is are was were be been to of in on at for and or but not no it its this that with from by as how what where when why who do does did can could should would will i we you my our your me us please guest guests room unit says say said isnt doesnt dont cant wont there here hi hello use used using have has had get got need want any some allow allowed available about into ' +
    // Hinglish filler words, so a Hindi-English guest message matches on its real topic (wifi, geyser ...).
    'hai hain nahi nahin kaam kar karo karun kare raha rahi rahe kya mein ka ki ke ko se bhi aur ye yeh wo woh ho hua gaya bhaiya didi ji abhi please plz').split(
    ' ',
  ),
);

// Words hosts and guests use for the same thing. Keep these lower case.
const SYNONYMS: Record<string, string[]> = {
  geyser: ['hot water', 'water heater', 'heater', 'shower'],
  heating: ['hot', 'warm', 'geyser'],
  wifi: ['wi-fi', 'internet', 'router', 'password', 'network'],
  power: ['electricity', 'light', 'inverter', 'power cut', 'mcb', 'trip'],
  ac: ['air conditioner', 'remote', 'cooling'],
  heater: ['room heater', 'blower', 'cold'],
  parking: ['car', 'bike', 'park'],
  checkin: ['check-in', 'arrival', 'key', 'lockbox', 'code', 'early'],
  checkout: ['check-out', 'leave', 'late', 'departure'],
  tv: ['television', 'netflix', 'remote'],
  water: ['tap', 'tank', 'pressure', 'ro', 'drinking'],
  gas: ['stove', 'cylinder', 'cooking', 'kitchen'],
};

export function storageToText(storage: string): string {
  return storage
    .replace(/<ac:structured-macro[\s\S]*?<\/ac:structured-macro>/g, ' ')
    .replace(/<ac:adf-extension[\s\S]*?<\/ac:adf-extension>/g, ' ')
    .replace(/<(br|\/p|\/li|\/tr|\/h[1-6])[^>]*>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/** Splits storage HTML into sections by h2/h3 headings. */
export function sectionsFromStorage(storage: string): { heading: string; text: string }[] {
  const parts = storage.split(/(?=<h[23][^>]*>)/i);
  return parts
    .map((part) => {
      const h = part.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/i);
      const heading = h ? storageToText(h[1]) : 'Overview';
      const body = h ? part.replace(h[0], '') : part;
      return { heading, text: storageToText(body) };
    })
    .filter((s) => s.text.length > 0);
}

/** Splits the plain-text fallback copy ("## Heading" lines) into sections. */
export function sectionsFromMarkdown(md: string): { heading: string; text: string }[] {
  return md
    .split(/\n(?=## )/)
    .map((block) => {
      const lines = block.split('\n');
      const first = lines[0].replace(/^#+\s*/, '').trim();
      return { heading: first || 'Overview', text: lines.slice(1).join('\n').trim() };
    })
    .filter((s) => s.text.length > 0);
}

function stem(w: string): string {
  if (w.length >= 6 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length >= 5 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length >= 5 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length >= 5 && w.endsWith('s')) return w.slice(0, -1);
  return w;
}

function tokensFrom(text?: string): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/['\u2019]/g, '') // isn't -> isnt, so contractions hit the stopword list
    .replace(/wi-?fi/g, 'wifi')
    .replace(/check[\s-]?in/g, 'checkin')
    .replace(/check[\s-]?out/g, 'checkout')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

export function keywords(question: string, ignore?: string[]): string[] {
  const skip = new Set(ignore ?? []);
  const base = tokensFrom(question).filter((w) => !STOP.has(w) && !skip.has(w));
  const out = new Set(base);
  for (const w of base) for (const s of SYNONYMS[w] ?? []) out.add(s);
  return [...out];
}

function matchesTerm(haystack: string, term: string): boolean {
  if (haystack.includes(term)) return true;
  const st = stem(term);
  return st !== term && haystack.includes(st);
}

/** Scores sections; requires real topic keyword hits (never matches only on unit/property names or Overview/Units). */
export function rankPassages(
  sections: { heading: string; text: string }[],
  question: string,
  unitName?: string,
  max = 3,
  propertyName?: string,
): Passage[] {
  const ignore = new Set([...tokensFrom(unitName), ...tokensFrom(propertyName)]);
  const directWords = Array.from(new Set(tokensFrom(question).filter((w) => !STOP.has(w) && !ignore.has(w))));
  const synonymWords = new Set<string>();
  for (const w of directWords) {
    for (const s of SYNONYMS[w] ?? []) {
      if (!directWords.includes(s)) synonymWords.add(s);
    }
  }
  const unit = unitName?.toLowerCase();

  return sections
    .filter((s) => !/^units$/i.test(s.heading.trim()))
    .map((s) => {
      // Same spelling folds as tokensFrom, so "wifi" in a question matches "Wi-Fi" in the manual.
      const fold = (x: string) => x.toLowerCase().replace(/wi-?fi/g, 'wifi');
      const h = fold(s.heading);
      const t = fold(s.text);
      let topicScore = 0;
      let directHits = 0;

      for (const w of directWords) {
        const inH = matchesTerm(h, w);
        const inT = matchesTerm(t, w);
        if (inH) topicScore += 2;
        if (inT) topicScore += 1;
        if (inH || inT) directHits++;
      }
      for (const sWord of synonymWords) {
        if (matchesTerm(h, sWord)) topicScore += 1;
        if (matchesTerm(t, sWord)) topicScore += 1;
      }

      if (topicScore === 0) return null;
      if (/^(overview|about this property)$/i.test(s.heading.trim()) && directHits === 0) return null;

      const unitBonus = unit && (h.includes(unit) || t.includes(unit)) ? 2 : 0;
      return {
        ...s,
        text: s.text.slice(0, 1200),
        score: topicScore + unitBonus,
        directHits,
        directTotal: directWords.length,
      };
    })
    .filter((p): p is Passage => Boolean(p))
    .sort((a, b) => b.score - a.score)
    .slice(0, max);
}
