/**
 * The shapes a pastry is cut or folded into.
 *
 * Drawn rather than typed. Unicode has a square and a parallelogram and
 * nothing at all for a scrunched cigar, a striated dome or a phyllo fan — and
 * the four it does have come from whatever font happens to be installed, so
 * their weights never match each other. These are one set at one weight.
 *
 * Every glyph is a 24×24 outline on a shared optical size, so the six sit on a
 * line together without one looming over the rest. They carry no fill: on a
 * printed card at 13px a filled shape is a blot, and the interior lines are
 * what tell an onion from a plain diagonal.
 *
 * `d` is a list because most of these are an outline plus the lines inside it.
 */

export const DISH_SHAPES = [
  {
    id: 'square',
    name: 'square',
    d: ['M5.5 5.5 H18.5 V18.5 H5.5 Z'],
  },
  {
    id: 'diagonal',
    name: 'diagonal',
    d: ['M9 5.5 H21 L15 18.5 H3 Z'],
  },
  {
    id: 'spiral',
    name: 'spiral',
    // An Archimedean spiral of two and a quarter turns, sampled every 20° —
    // smooth enough at 48px, and at 13px the sampling is well under a pixel.
    d: [
      'M12 11.3 L12.35 11.16 L12.79 11.21 L13.22 11.49 L13.53 12 L13.61 12.67 L13.38 13.38 ' +
        'L12.83 13.99 L12 14.37 L11.01 14.38 L10.03 13.97 L9.24 13.14 L8.8 12 L8.85 10.7 ' +
        'L9.44 9.44 L10.54 8.47 L12 7.97 L13.62 8.08 L15.15 8.85 L16.3 10.22 L16.87 12 ' +
        'L16.69 13.94 L15.74 15.74 L14.1 17.07 L12 17.7 L9.74 17.46 L7.67 16.33 L6.16 14.42 ' +
        'L5.47 12 L5.77 9.42 L7.09 7.09 L9.26 5.39 L12 4.63 L14.9 5 L17.5 6.5 L19.38 8.94 L20.2 12',
    ],
  },
  {
    id: 'cigar',
    name: 'cigar',
    // Upright, and deliberately plain. The onion and the fan both need their
    // interior lines to be legible at all; if the cigar had them too, half the
    // set would read as the same grey smudge at print size. It is the only
    // tall narrow one, which is enough.
    d: ['M9.5 6 A2.5 2.5 0 0 1 14.5 6 V18 A2.5 2.5 0 0 1 9.5 18 Z'],
  },
  {
    id: 'onion',
    name: 'onion',
    // The Gaziantep midye: a diagonal with the obtuse corners rounded away,
    // combed along its long axis. The deep rounding is load-bearing — a
    // lightly rounded one is indistinguishable from the plain diagonal beside
    // it on the card, which would leave the ridges doing all the work.
    d: [
      'M13.5 6 L19.5 6 L17.08 13.25 Q15.5 18 10.5 18 L4.5 18 L6.92 10.75 Q8.5 6 13.5 6 Z',
      'M6.01 13.46 L15.33 6 M4.5 18 L19.5 6 M8.67 18 L17.99 10.54',
    ],
  },
  {
    id: 'ginkgo',
    name: 'ginkgo',
    // A pinched stem opening into a fan, with three fold lines.
    d: [
      'M12 21 V14.5',
      'M12 14.5 L3.07 11.25 A9.5 9.5 0 0 1 20.93 11.25 Z',
      'M12 14.5 L7.54 6.11 M12 14.5 L12 5 M12 14.5 L16.46 6.11',
    ],
  },
] as const;

export type DishShapeId = (typeof DISH_SHAPES)[number]['id'];

const BY_ID = new Map(DISH_SHAPES.map((s) => [s.id as string, s]));

export function isDishShape(v: unknown): v is DishShapeId {
  return typeof v === 'string' && BY_ID.has(v);
}

export function shapeById(id: string | null | undefined) {
  return id ? BY_ID.get(id) : undefined;
}

/** The shapes a card actually uses, in the order they're defined. */
export function shapesUsed(ids: (string | null | undefined)[]) {
  const used = new Set(ids.filter(isDishShape));
  return DISH_SHAPES.filter((s) => used.has(s.id));
}
