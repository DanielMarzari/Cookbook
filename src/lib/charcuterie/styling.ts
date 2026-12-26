import type { Cat } from './types';

/**
 * How to handle a whole category, rather than a named arrangement per item.
 *
 * The board used to make you choose an arrangement for every ingredient you
 * picked — prosciutto as the ruffle or the grissini wrap, crackers toppled or
 * stood on edge. That was a decision where there was no real choice to make.
 * Crackers are crackers; you put them where there is room. Asking anyway turned
 * a pleasure into a form.
 *
 * What was actually worth keeping is the handful of things a category wants
 * doing to it, which is the same advice whichever cheese or whichever salami
 * you happen to have picked. So it lives here, said once, read while you build
 * rather than answered per item.
 *
 * The per-item `cuts` are still in the catalogue and still drive how a thing is
 * drawn. They are no longer a question put to you.
 */
export interface StylingNote {
  /** The heading, plural and plain: "Meats", "Cheeses". */
  label: string;
  /** One sentence on what the category wants. */
  lead: string;
  /** Two to four concrete moves, shortest first. */
  moves: string[];
}

/**
 * Keyed by the categories that have something to say. A category absent here
 * genuinely has no technique worth printing — you put the thing on the board.
 */
export const STYLING: Partial<Record<Cat, StylingNote>> = {
  meat: {
    label: 'Meats',
    lead: 'Air is the ingredient. Flat slices read as lunch meat however good the ham is.',
    moves: [
      'Pinch a slice at its centre and let the edges fall — that is the ruffle, and it is most of the job.',
      'For a rose: overlap slices around the rim of a wine glass, invert onto the board, lift the glass away.',
      'Fold firmer slices in quarters into fans and shingle them in a meandering line.',
      'Pan-fry chorizo coins a minute a side and they curl into cups. Serve them warm.',
    ],
  },
  cheese: {
    label: 'Cheeses',
    lead: 'Cut to suit the texture, and cut enough of it before anyone arrives — nobody wants to be first to hack at a whole wheel.',
    moves: [
      'Soft rounds: slice into triangles and flip every other one so the points alternate. Or take the top rind off and leave a spoon in it.',
      'Hard and aged: drive a pick in at an angle and lever off shards. Slicing an old gouda wastes the crystals.',
      'Keep the rind on every piece where the rind is handsome — a dark edge repeating down a fan does the decorating for you.',
      'Out of the fridge an hour ahead. Cold cheese tastes of almost nothing.',
    ],
  },
  fruit: {
    label: 'Fresh fruit',
    lead: 'Cut faces catch the light; whole fruit sits there. Show the inside of something.',
    moves: [
      'Slice thin, stand the slices on edge in a ring and roll it inward for a flower.',
      'Fan anything you can hold together at one end — press gently and let it splay.',
      'Stand a fig up, cut down twice not quite through the base, press it open.',
      'Grapes stay in small clusters with the stem on. Loose grapes roll around and look like spare parts.',
    ],
  },
  dried: {
    label: 'Dried fruit',
    lead: 'Dark, matte and small, so it reads as texture rather than as a thing — use it to break up pale runs.',
    moves: [
      'Shingle coins in a curving line so they read as one ribbon rather than a scatter.',
      'Pile into the gaps round bowls where nothing else fits.',
    ],
  },
  cracker: {
    label: 'Crackers & bread',
    lead: 'Structure, not decoration. The only real rule is that they must stay reachable.',
    moves: [
      'Stand them on edge between two cheeses, or let a stack topple into a curve.',
      'Keep a few off the board entirely — they go soft against anything damp.',
      'Bias-cut a baguette at 45° for the longest face and the most crust.',
    ],
  },
  spread: {
    label: 'Spreads & honey',
    lead: 'Everything wet goes in its own vessel, or it finds its way into everything else.',
    moves: [
      'Small bowls, and set them down before you place anything around them.',
      'A square of honeycomb needs no bowl, but it leaks — give it a clear patch of board.',
      'Leave a knife or a spoon with each one.',
    ],
  },
  nut: {
    label: 'Nuts',
    lead: 'The gap filler. Pour them into the awkward triangles between round things.',
    moves: [
      'Shell them beforehand. In-shell nuts are a project, not a snack.',
      'Oily ones — marcona almonds especially — want a small bowl or they grease everything they touch.',
    ],
  },
  briny: {
    label: 'Olives & pickles',
    lead: 'Sharp and wet. They cut through the fat of everything else, and they need somewhere for the stones to go.',
    moves: [
      'Bowl them, and put an empty one beside it for pits.',
      'Fan a cornichon by slicing it lengthways three times from the tip and pressing down.',
    ],
  },
  veg: {
    label: 'Vegetables',
    lead: 'The crunch and the colour that stops a board being beige.',
    moves: [
      'Break endive into separate leaves and fan them, points outward.',
      'Cut raw vegetables longer than you think — they want to reach the dip.',
    ],
  },
  sweet: {
    label: 'Something sweet',
    lead: 'One or two pieces, placed deliberately. A board of sweets is a dessert board.',
    moves: [
      'Tuck chocolate against something salty rather than giving it its own quarter.',
    ],
  },
  garnish: {
    label: 'Garnish',
    lead: 'Last, and less than you think. Herbs go on once everything else has found its place.',
    moves: [
      'Tuck sprigs into the seams between zones, not on top of the food.',
      'Anything that wilts goes on in the final minute.',
    ],
  },
};

/** The notes for whatever is actually on this board, in a stable order. */
export function stylingFor(cats: Iterable<Cat>): StylingNote[] {
  const order = Object.keys(STYLING) as Cat[];
  const want = new Set(cats);
  return order.filter((c) => want.has(c)).map((c) => STYLING[c]!);
}
