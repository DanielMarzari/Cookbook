import { shapeById } from '@/lib/events/shapes';

/**
 * One shape glyph, drawn at whatever size you ask for.
 *
 * The stroke is derived from the size rather than fixed, so a glyph is always
 * one printed pixel of ink no matter how large it's drawn — the 24-unit
 * viewBox scales, and a stroke-width that didn't compensate would come out
 * hairline on the picker and heavy on the card.
 *
 * Colour comes from `currentColor`, so a glyph follows the ink of whatever it
 * sits in: the card's own ink, and the faint grey of a dish struck through for
 * a guest who can't eat it.
 */
export default function DishShape({
  shape,
  size = 13,
  weight = 1,
  className = '',
  style,
}: {
  shape: string | null | undefined;
  size?: number;
  /** Rendered stroke in pixels. */
  weight?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const s = shapeById(shape);
  if (!s) return null;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={(24 / size) * weight}
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      style={{ display: 'inline-block', verticalAlign: '-0.08em', flex: 'none', ...style }}
    >
      {s.d.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}
