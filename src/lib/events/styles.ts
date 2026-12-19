/**
 * Twelve menu identities and six papers, as data.
 *
 * The card is ONE component (components/events/MenuCard.tsx); a style is a set
 * of custom properties it reads. Nothing here is per-style markup, so a
 * thirteenth identity is one entry in this array and the two axes stay
 * independent — any style prints on any stock without anyone writing the pair.
 *
 * Faces are system stacks on purpose. A webfont would be a network dependency
 * on the one page whose job is to come out of a printer.
 */

export interface MenuStyle {
  id: string;
  name: string;
  /** What kind of night it suits, shown next to the swatch. */
  note: string;
  vars: Record<string, string>;
}

const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';

export const MENU_STYLES: MenuStyle[] = [
  {
    id: 's-engraved', name: 'Engraved', note: 'formal, hairline',
    vars: {
      '--face-d': 'Didot, "Bodoni MT", Georgia, serif',
      '--face-b': 'Didot, "Bodoni MT", Georgia, serif',
      '--hd-size': '13px', '--hd-track': '0.34em', '--hd-case': 'uppercase',
      '--dish': '16px', '--cn-track': '0.26em',
    },
  },
  {
    id: 's-copper', name: 'Copperplate', note: 'stamped, official',
    vars: {
      '--face-d': 'Copperplate, "Copperplate Gothic Light", Georgia, serif',
      '--face-b': 'Baskerville, Georgia, serif',
      '--hd-size': '15px', '--hd-track': '0.2em', '--hd-case': 'uppercase',
      '--dish': '15px', '--cn-track': '0.24em',
    },
  },
  {
    id: 's-oldstyle', name: 'Old style', note: 'bookish, warm',
    vars: {
      '--face-d': '"Iowan Old Style", "Hoefler Text", Georgia, serif',
      '--face-b': '"Iowan Old Style", "Hoefler Text", Georgia, serif',
      '--hd-size': '25px', '--dish': '16px', '--cn-track': '0.17em', '--gap': '21px',
    },
  },
  {
    id: 's-trattoria', name: 'Trattoria', note: 'italian, familiar',
    vars: {
      '--face-d': 'Palatino, "Palatino Linotype", Georgia, serif',
      '--face-b': 'Palatino, "Palatino Linotype", Georgia, serif',
      '--hd-size': '23px', '--hd-style': 'italic', '--dish': '15.5px',
    },
  },
  {
    id: 's-bistro', name: 'Bistro', note: 'french, humanist',
    vars: {
      '--face-d': 'Optima, "Gill Sans", "Gill Sans MT", sans-serif',
      '--face-b': 'Optima, "Gill Sans", "Gill Sans MT", sans-serif',
      '--hd-size': '24px', '--dish': '15px', '--sub-style': 'normal', '--cn-track': '0.22em',
    },
  },
  {
    id: 's-typed', name: 'Typewriter', note: 'casual, zine',
    vars: {
      '--face-d': '"Courier New", Courier, monospace',
      '--face-b': '"Courier New", Courier, monospace',
      '--align': 'left', '--hd-size': '13px', '--hd-track': '0.12em', '--hd-case': 'uppercase',
      '--dish': '12.5px', '--sub': '11px', '--sub-style': 'normal',
      '--cn-track': '0.04em', '--cn-case': 'lowercase', '--or-style': 'normal', '--gap': '16px',
    },
  },
  {
    id: 's-modern', name: 'Modern', note: 'the house voice',
    vars: {
      '--face-d': SANS, '--face-b': SANS, '--align': 'left',
      '--hd-size': '13px', '--hd-track': '0.16em', '--hd-case': 'uppercase',
      '--dish': '14.5px', '--sub-style': 'normal', '--cn-track': '0.14em',
      '--or-case': 'uppercase', '--or-style': 'normal', '--or-track': '0.14em',
    },
  },
  {
    id: 's-geometric', name: 'Geometric', note: 'bauhaus, wide',
    vars: {
      '--face-d': 'Futura, "Avenir Next", Avenir, sans-serif',
      '--face-b': 'Futura, "Avenir Next", Avenir, sans-serif',
      '--hd-size': '17px', '--hd-track': '0.3em', '--hd-case': 'uppercase',
      '--dish': '14px', '--sub-style': 'normal', '--cn-track': '0.26em', '--gap': '22px',
    },
  },
  {
    id: 's-script', name: 'Script', note: 'celebration',
    vars: {
      '--face-d': '"Snell Roundhand", "Apple Chancery", cursive',
      '--face-b': 'Baskerville, Georgia, serif',
      '--hd-size': '33px', '--dish': '15.5px', '--cn-track': '0.2em', '--gap': '20px',
    },
  },
  {
    id: 's-slab', name: 'Slab', note: 'american, sturdy',
    vars: {
      '--face-d': '"American Typewriter", Rockwell, Georgia, serif',
      '--face-b': '"American Typewriter", Rockwell, Georgia, serif',
      '--hd-size': '20px', '--hd-track': '0.06em', '--hd-case': 'uppercase',
      '--dish': '14px', '--sub-style': 'normal',
    },
  },
  {
    id: 's-quiet', name: 'Quiet', note: 'sparse, all air',
    vars: {
      '--face-d': SANS, '--face-b': SANS,
      '--hd-size': '10.5px', '--hd-track': '0.42em', '--hd-case': 'uppercase',
      '--dish': '12.5px', '--sub': '10.5px', '--sub-style': 'normal',
      '--cn-size': '8.5px', '--cn-track': '0.3em', '--gap': '27px', '--pad': '50px 34px',
    },
  },
  {
    id: 's-hand', name: 'Hand', note: 'supper club',
    vars: {
      '--face-d': '"Bradley Hand", "Marker Felt", cursive',
      '--face-b': '"Bradley Hand", "Marker Felt", cursive',
      '--hd-size': '27px', '--dish': '15.5px', '--sub-style': 'normal',
      '--cn-track': '0.1em', '--or-style': 'normal',
    },
  },
];

export interface MenuStock {
  id: string;
  name: string;
  /** Paper, so it carries its own ink — see MenuCard for why that matters. */
  paper: string;
  ink: string;
  faint: string;
  edge: string;
}

export const MENU_STOCKS: MenuStock[] = [
  { id: 'plain',  name: 'Plain',  paper: '#ffffff', ink: '#111111', faint: '#767676', edge: '#d8d8d8' },
  { id: 'cream',  name: 'Cream',  paper: '#fbf7ef', ink: '#1a1712', faint: '#7b7466', edge: '#e6ddcb' },
  { id: 'grey',   name: 'Grey',   paper: '#f1f0ed', ink: '#1a1a18', faint: '#75736c', edge: '#dedcd6' },
  { id: 'laid',   name: 'Laid',   paper: '#fdfbf6', ink: '#191712', faint: '#7b7466', edge: '#e7e0d2' },
  // Was called "Framed" when the double rule was baked into it. The rule is
  // its own axis now, so this is just the brightest paper with the darkest
  // edge — the id is unchanged, so nobody's saved choice moved.
  { id: 'framed', name: 'Board',  paper: '#fffdf9', ink: '#15130f', faint: '#7a7365', edge: '#cfc6b4' },
  { id: 'ivory',  name: 'Ivory',  paper: '#fffcf2', ink: '#181509', faint: '#7d7561', edge: '#e8dfc4' },
];

/**
 * The rule around the edge — the third axis.
 *
 * It was a property of one paper, which meant the only way to have a border
 * was to accept that paper's colour too. A rule is not a colour, so it is its
 * own choice now: any frame on any paper in any style.
 *
 * `rings` are concentric bands drawn outward from the card edge, alternating
 * paper and ink and starting with paper — so [3, 1] is a 3px gap then a 1px
 * rule, which is the classic double. `inset` is a hairline drawn that many
 * pixels inside the edge, the way a letterpress menu is ruled.
 */
export interface MenuFrame {
  id: string;
  name: string;
  note: string;
  rings?: number[];
  inset?: number;
  corners?: boolean;
}

export const MENU_FRAMES: MenuFrame[] = [
  { id: 'none',        name: 'None',        note: 'edge only' },
  { id: 'double',      name: 'Double',      note: 'two hairlines', rings: [3, 1] },
  { id: 'thickthin',   name: 'Thick, thin', note: 'heavier outside', rings: [2, 3] },
  { id: 'inset',       name: 'Inset',       note: 'ruled within', inset: 13 },
  { id: 'insetdouble', name: 'Inset double', note: 'both', rings: [3, 1], inset: 13 },
  { id: 'corners',     name: 'Corners',     note: 'four brackets', corners: true },
];

/**
 * How hard the card presses.
 *
 * The palette is drawn for a screen, where #767676 on white is comfortable
 * secondary text. A laser lays that down as a halftone screen — roughly half
 * the dots on the page simply absent — and at 8.5px, italic, it comes out
 * weak and broken. A #d8d8d8 hairline is a 15% screen and can all but vanish.
 *
 * So this pulls the greys toward black by a fixed amount each. Paper is left
 * alone: browsers don't print background colours by default, which is the
 * right outcome here — a tinted background on a laser means a grey screen
 * behind the type and a lot of toner for nothing.
 *
 * This is a property of the printer, not of the menu, so it is not stored
 * with the event. See MenuPrint, which keeps it per browser.
 */
export interface MenuInk {
  id: string;
  name: string;
  note: string;
  /** How far toward black, 0 = untouched, 1 = black. */
  ink: number;
  faint: number;
  edge: number;
  /** The rule under the title, which is drawn at partial opacity. */
  rule: number;
}

export const MENU_INKS: MenuInk[] = [
  { id: 'normal', name: 'As drawn', note: 'screen values',    ink: 0,    faint: 0,    edge: 0,    rule: 0.4 },
  { id: 'darker', name: 'Darker',   note: 'a step up',        ink: 0.3,  faint: 0.34, edge: 0.3,  rule: 0.6 },
  { id: 'laser',  name: 'Laser',    note: 'darkest, for toner', ink: 1,  faint: 0.62, edge: 0.58, rule: 0.85 },
];

export const DEFAULT_INK = 'normal';

export function inkById(id: string | null | undefined): MenuInk {
  return MENU_INKS.find((i) => i.id === id) ?? MENU_INKS[0];
}

/** Mix a hex colour toward black. */
function toBlack(hex: string, t: number): string {
  if (t <= 0) return hex;
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    .map((v) => Math.round(v * (1 - t)).toString(16).padStart(2, '0'))
    .join('');
  return `#${ch}`;
}

/**
 * The same paper with its greys pressed harder. The id is preserved, so
 * anything keying off it (the laid pattern) still works, and paper is
 * untouched, so the card looks the same on screen in the parts that matter.
 */
export function inkedStock(stock: MenuStock, inkId: string | null | undefined): MenuStock {
  const level = inkById(inkId);
  if (level.id === 'normal') return stock;
  return {
    ...stock,
    ink: toBlack(stock.ink, level.ink),
    faint: toBlack(stock.faint, level.faint),
    edge: toBlack(stock.edge, level.edge),
  };
}

export const DEFAULT_STYLE = 's-oldstyle';
export const DEFAULT_STOCK = 'plain';
export const DEFAULT_FRAME = 'none';

export function styleById(id: string): MenuStyle {
  return MENU_STYLES.find((s) => s.id === id) ?? MENU_STYLES.find((s) => s.id === DEFAULT_STYLE)!;
}
export function stockById(id: string): MenuStock {
  return MENU_STOCKS.find((s) => s.id === id) ?? MENU_STOCKS[0];
}
export function frameById(id: string | null | undefined): MenuFrame {
  return MENU_FRAMES.find((f) => f.id === id) ?? MENU_FRAMES[0];
}
