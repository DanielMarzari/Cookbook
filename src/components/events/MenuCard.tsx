import type { EventCourse, EventDish } from '@/lib/events/types';
import { DIET_MARK_LABEL, marksFor, universalTags } from '@/lib/events/types';
import { styleById, stockById } from '@/lib/events/styles';
import { shapesUsed } from '@/lib/events/shapes';
import DishShape from './DishShape';

/** "tree nuts, gluten and dairy" — a list a person would read aloud. */
function sentenceList(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * The printed card — one component, every identity.
 *
 * A style is a set of custom properties and a stock is a set of colours, and
 * the two never touch each other, so any of the twelve prints on any of the six
 * without a single hand-written combination.
 *
 * Stocks carry their own ink rather than reading the page's theme tokens. A
 * cream card is paper: it stays cream in dark mode instead of pretending to be
 * a dark card, because what is on screen here is a preview of something that
 * comes out of a printer.
 */
export default function MenuCard({
  courses,
  title,
  dateline,
  styleId,
  stockId,
  showKey = true,
  className = '',
  dimFor,
}: {
  courses: EventCourse[];
  title: string;
  dateline?: string;
  styleId: string;
  stockId: string;
  showKey?: boolean;
  className?: string;
  /** When set, dishes this guest can't eat are struck through. */
  dimFor?: (dish: EventDish) => boolean;
}) {
  const style = styleById(styleId);
  const stock = stockById(stockId);

  const vars = {
    '--face-d': '"Helvetica Neue", Helvetica, Arial, sans-serif',
    '--face-b': '"Helvetica Neue", Helvetica, Arial, sans-serif',
    '--align': 'center',
    '--dish': '15px', '--dish-lh': '1.4',
    '--sub': '11.5px', '--sub-style': 'italic',
    '--cn-size': '9.5px', '--cn-track': '0.2em', '--cn-case': 'uppercase',
    '--hd-size': '20px', '--hd-track': '0.02em', '--hd-case': 'none', '--hd-style': 'normal',
    '--gap': '19px',
    '--or-style': 'italic', '--or-case': 'lowercase', '--or-track': '0.02em',
    '--pad': '38px 30px',
    ...style.vars,
    '--paper': stock.paper,
    '--ink': stock.ink,
    '--faint': stock.faint,
    '--edge': stock.edge,
  } as React.CSSProperties;

  const laid =
    stock.id === 'laid'
      ? { backgroundImage: 'repeating-linear-gradient(90deg, rgba(0,0,0,.022) 0 1px, transparent 1px 4px)' }
      : undefined;

  const allDishes = courses.flatMap((c) => c.dishes);
  // Tags the whole card shares are stated once at the foot instead of after
  // every name. The strike-through for a guest who can't eat something reads
  // the dish's own tags, not these marks, so it is unaffected.
  const shared = universalTags(allDishes);
  const sharedLine = shared.size
    ? sentenceList([...shared].map((t) => DIET_MARK_LABEL[t]!).filter(Boolean))
    : '';

  const usedMarks = new Set<string>();
  allDishes.forEach((d) => marksFor(d, shared).split(' ').filter(Boolean).forEach((m) => usedMarks.add(m)));
  const usedShapes = shapesUsed(allDishes.map((d) => d.shape));

  return (
    <div
      className={`menu-card ${className}`}
      style={{
        ...vars,
        ...laid,
        fontFamily: 'var(--face-b)',
        textAlign: 'var(--align)' as React.CSSProperties['textAlign'],
        color: 'var(--ink)',
        background: 'var(--paper)',
        border: stock.id === 'framed' ? `1px solid ${stock.edge}` : `1px solid ${stock.edge}`,
        boxShadow: stock.id === 'framed' ? `0 0 0 3px ${stock.paper}, 0 0 0 4px ${stock.edge}` : undefined,
        padding: 'var(--pad)',
      }}
    >
      <div
        style={{
          fontFamily: 'var(--face-d)', fontSize: 'var(--hd-size)', letterSpacing: 'var(--hd-track)',
          textTransform: 'var(--hd-case)' as React.CSSProperties['textTransform'],
          fontStyle: 'var(--hd-style)' as React.CSSProperties['fontStyle'], lineHeight: 1.15,
        }}
      >
        {title}
      </div>
      {dateline && (
        <div style={{ fontSize: '10.5px', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--faint)', marginTop: 7 }}>
          {dateline}
        </div>
      )}

      <hr
        style={{
          border: 0, borderTop: `1px solid ${stock.ink}`, opacity: 0.4,
          width: style.vars['--align'] === 'left' ? '100%' : 44,
          margin: style.vars['--align'] === 'left' ? '17px 0 22px' : '17px auto 22px',
        }}
      />

      {courses.map((course) => (
        <div key={course.index} style={{ marginBottom: 'var(--gap)' }}>
          {course.name && (
            <span
              style={{
                fontSize: 'var(--cn-size)', letterSpacing: 'var(--cn-track)',
                textTransform: 'var(--cn-case)' as React.CSSProperties['textTransform'],
                color: 'var(--faint)', display: 'block', marginBottom: 6,
              }}
            >
              {course.name}
            </span>
          )}
          {course.dishes.map((dish, i) => (
            <div key={dish.id}>
              {course.isChoice && i > 0 && (
                <div
                  style={{
                    fontSize: '10.5px', fontStyle: 'var(--or-style)' as React.CSSProperties['fontStyle'],
                    textTransform: 'var(--or-case)' as React.CSSProperties['textTransform'],
                    letterSpacing: 'var(--or-track)', color: 'var(--faint)', margin: '6px 0',
                  }}
                >
                  or
                </div>
              )}
              <div
                style={{
                  fontSize: 'var(--dish)', lineHeight: 'var(--dish-lh)',
                  ...(dimFor?.(dish)
                    ? { color: 'var(--faint)', textDecoration: 'line-through', textDecorationColor: stock.edge }
                    : {}),
                }}
              >
                {/* 17px, not 12. The artwork sits inside a 24-unit frame, so
                    its optical size is well under the box — and below about
                    16px the spiral's coils and the onion's ridges close up into
                    a grey dot. A lighter stroke keeps it from shouting over a
                    15px dish name. */}
                {dish.shape && (
                  <DishShape shape={dish.shape} size={17} weight={0.9} style={{ marginRight: 5, verticalAlign: '-0.12em' }} />
                )}
                {dish.title}
                {marksFor(dish, shared) && (
                  <span style={{ fontSize: 8, letterSpacing: '0.08em', color: 'var(--faint)', verticalAlign: 'super', marginLeft: 3, fontStyle: 'normal' }}>
                    {marksFor(dish, shared)}
                  </span>
                )}
                {dish.subtitle && (
                  <span
                    style={{
                      fontSize: 'var(--sub)', fontStyle: 'var(--sub-style)' as React.CSSProperties['fontStyle'],
                      color: 'var(--faint)', display: 'block', marginTop: 1,
                    }}
                  >
                    {dish.subtitle}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      ))}

      {showKey && (usedShapes.length > 0 || sharedLine || usedMarks.size > 0) && (
        <div
          style={{
            marginTop: 22, paddingTop: 11, borderTop: `1px solid ${stock.edge}`,
            fontSize: 8.5, letterSpacing: '0.08em', color: 'var(--faint)', textAlign: 'left', lineHeight: 1.75,
          }}
        >
          {/* What each glyph is. Without it a box of near-identical pastries
              is a guessing game, which is the whole reason the shapes print. */}
          {usedShapes.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 10px', alignItems: 'center', marginBottom: sharedLine || usedMarks.size ? 5 : 0 }}>
              {usedShapes.map((s) => (
                <span key={s.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <DishShape shape={s.id} size={14} weight={0.9} />
                  {s.name.toUpperCase()}
                </span>
              ))}
            </div>
          )}
          {sharedLine && (
            <div style={{ marginBottom: usedMarks.size ? 5 : 0 }}>
              EVERYTHING HERE CONTAINS {sharedLine.toUpperCase()}
            </div>
          )}
          {/* Only the marks this card actually uses — a key explaining symbols
              that appear nowhere is noise on a small card. */}
          {[
            ['D', 'DAIRY'], ['G', 'GLUTEN'], ['N', 'TREE NUTS'], ['P', 'PEANUT'],
            ['S', 'SESAME'], ['E', 'EGG'], ['SF', 'SHELLFISH'], ['A', 'ALCOHOL'],
          ]
            .filter(([m]) => usedMarks.has(m))
            .map(([m, label]) => `${m} ${label}`)
            .join(' · ')}
        </div>
      )}
    </div>
  );
}
