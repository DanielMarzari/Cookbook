// Format minutes into human-readable time string
// e.g. 90 → "1h 30m", 60 → "1h", 30 → "30m", 1500 → "1d 1h"
export function formatTime(minutes: number | undefined | null): string {
  if (!minutes || minutes <= 0) return '—';

  const days = Math.floor(minutes / (24 * 60));
  const hours = Math.floor((minutes % (24 * 60)) / 60);
  const mins = minutes % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0) parts.push(`${mins}m`);

  return parts.join(' ') || '—';
}

// Convert a decimal number to a display fraction string
// e.g. 0.75 → "¾", 1.5 → "1½", 0.333 → "⅓"
export function toFraction(n: number): string {
  if (n === 0) return '0';
  const whole = Math.floor(n);
  const frac = n - whole;

  const fractions: [number, string][] = [
    [0, ''], [0.125, '⅛'], [0.2, '⅕'], [0.25, '¼'], [1 / 3, '⅓'],
    [0.375, '⅜'], [0.4, '⅖'], [0.5, '½'], [0.6, '⅗'], [0.625, '⅝'],
    [2 / 3, '⅔'], [0.75, '¾'], [0.8, '⅘'], [0.875, '⅞'],
  ];

  let bestFrac = '';
  let bestDiff = 0.05;
  for (const [val, symbol] of fractions) {
    const diff = Math.abs(frac - val);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestFrac = symbol;
    }
  }

  if (whole > 0 && bestFrac) return `${whole}${bestFrac}`;
  if (whole > 0) return String(whole);
  if (bestFrac) return bestFrac;
  return String(Math.round(n * 100) / 100);
}

// Title-case an ingredient name: "bell pepper" → "Bell Pepper", "sugar (confectioners)" → "Sugar (Confectioners)"
// Preserves short words like "of", "and", "or" in lowercase unless first word
const LOWERCASE_WORDS = new Set(['of', 'and', 'or', 'the', 'a', 'an', 'in', 'with', 'for', 'to', 'per']);

export function titleCaseIngredient(name: string): string {
  if (!name) return name;
  return name
    .split(/\s+/)
    .map((word, i) => {
      if (i > 0 && LOWERCASE_WORDS.has(word.toLowerCase())) return word.toLowerCase();
      if (word.startsWith('(')) return '(' + word.charAt(1).toUpperCase() + word.slice(2);
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/**
 * The short name a branch goes by inside its family, read off its title.
 *
 * Branch titles are written as "Biscotti — Anisette": the dish, then what makes
 * this one different. The part after the separator is the whole of what the
 * version chips need to say, so it is what the label is derived from.
 *
 * Returns null when a title has no separator. A title that is just a name
 * ("Jerusalem Bagel Recipe") has no shorter form hiding in it, and lowercasing
 * the whole thing into the label would only print the title twice — the chips
 * already fall back to the title when there is no label.
 *
 * A bare hyphen counts only with spaces around it, so "Twice-Baked Potatoes"
 * stays one name.
 */
export function labelFromTitle(title: string | null | undefined): string | null {
  if (!title) return null;
  const parts = title.split(/\s+[—–:]\s*|\s+-\s+/);
  if (parts.length < 2) return null;
  const tail = parts[parts.length - 1].trim().toLowerCase();
  return tail || null;
}

// Read a typed quantity: "1/2", "1 1/2", "1-1/2", "½", "1½", "1.5", ".5".
// Returns null when the text is not a quantity (so a half-typed "1/" can be
// left alone rather than snapping to 0 under the cursor).
const UNICODE_FRACTIONS: Record<string, number> = {
  '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅕': 1 / 5, '⅖': 2 / 5,
  '⅗': 3 / 5, '⅘': 4 / 5, '⅙': 1 / 6, '⅚': 5 / 6, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8,
};

export function parseQuantity(text: string): number | null {
  let s = text.trim().replace(/⁄/g, '/');
  if (!s) return 0;
  // "1½" → "1 1/2" style: pull a unicode fraction off the end.
  let extra = 0;
  const last = s.slice(-1);
  if (last in UNICODE_FRACTIONS) {
    extra = UNICODE_FRACTIONS[last];
    s = s.slice(0, -1).trim();
    if (!s) return extra;
  }
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^(\d+)\s*[\s-]\s*(\d+)\s*\/\s*(\d+)$/))) {
    const d = Number(m[3]);
    return d ? Number(m[1]) + Number(m[2]) / d + extra : null;
  }
  if ((m = s.match(/^(\d+)\s*\/\s*(\d+)$/))) {
    const d = Number(m[2]);
    return d && !extra ? Number(m[1]) / d : null;
  }
  if (/^(\d+\.?\d*|\.\d+)$/.test(s)) return Number(s) + extra;
  return null;
}

// The editable form of a stored quantity: 0.5 → "1/2", 1.5 → "1 1/2",
// 0.333… → "1/3"; anything that isn't a kitchen fraction stays a decimal.
export function quantityToText(n: number): string {
  if (!n) return '';
  const whole = Math.floor(n);
  const frac = n - whole;
  if (frac < 1e-6) return String(whole);
  for (const d of [2, 3, 4, 8, 5, 6, 16]) {
    const num = Math.round(frac * d);
    if (num > 0 && num < d && Math.abs(frac - num / d) < 1e-3) {
      return whole ? `${whole} ${num}/${d}` : `${num}/${d}`;
    }
  }
  return String(Math.round(n * 1000) / 1000);
}
