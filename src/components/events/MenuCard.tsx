import type { EventCourse, EventDish } from '@/lib/events/types';
import { DIET_MARK_LABEL, marksFor, universalTags } from '@/lib/events/types';
import { styleById, stockById, frameById, inkById, inkedStock, type MenuFrame, type MenuStock } from '@/lib/events/styles';
import DishShape from './DishShape';

/**
 * The rule around the card.
 *
 * `rings` become concentric box-shadows, which draw outside the border and so
 * cost no layout — the card does not shift when you change frame. Bands
 * alternate paper and ink starting with paper, so the gap between rules is the
 * card's own colour rather than whatever is behind it.
 */
function ringOutline(frame: MenuFrame, stock: MenuStock) {
  // The outer rule is drawn twice, on purpose.
  //
  // The box-shadow below gives the gap the card's own colour on screen, which
  // an outline cannot do — an outline shows whatever is behind the card. But
  // browsers drop shadows from print unless the reader thinks to tick
  // "Background graphics", and a frame that silently fails to print is worse
  // than one that looks slightly plainer. An outline always prints. The two
  // land on exactly the same pixels, so together they cost nothing.
  if (!frame.rings?.length) return {};
  const [offset, width] = [frame.rings[0], frame.rings[1] ?? 1];
  return {
    outline: `${width}px solid ${stock.edge}`,
    outlineOffset: `${offset}px`,
  };
}

function ringShadow(frame: MenuFrame, stock: MenuStock): string | undefined {
  if (!frame.rings?.length) return undefined;
  const layers: string[] = [];
  let at = 0;
  frame.rings.forEach((w, i) => {
    at += w;
    layers.push(`0 0 0 ${at}px ${i % 2 === 0 ? stock.paper : stock.edge}`);
  });
  return layers.join(', ');
}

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
  frameId,
  inkId,
  showKey = true,
  className = '',
  dimFor,
}: {
  courses: EventCourse[];
  title: string;
  dateline?: string;
  styleId: string;
  stockId: string;
  frameId?: string;
  inkId?: string;
  showKey?: boolean;
  className?: string;
  /** When set, dishes this guest can't eat are struck through. */
  dimFor?: (dish: EventDish) => boolean;
}) {
  const style = styleById(styleId);
  // One adjusted palette, so every rule, mark and glyph below picks the
  // darkening up without being told about it individually.
  const stock = inkedStock(stockById(stockId), inkId);
  const level = inkById(inkId);
  const frame = frameById(frameId);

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
        border: `1px solid ${stock.edge}`,
        boxShadow: ringShadow(frame, stock),
        ...ringOutline(frame, stock),
        padding: 'var(--pad)',
        position: 'relative',
      }}
    >
      {/* Drawn over the card rather than around it, so a rule inside the
          margin costs no layout and never pushes the type about. */}
      {frame.inset !== undefined && (
        <div
          aria-hidden
          style={{
            position: 'absolute', inset: frame.inset,
            border: `1px solid ${stock.edge}`, pointerEvents: 'none',
          }}
        />
      )}
      {frame.corners &&
        ([
          { top: 10, left: 10, borderTopWidth: 1, borderLeftWidth: 1 },
          { top: 10, right: 10, borderTopWidth: 1, borderRightWidth: 1 },
          { bottom: 10, left: 10, borderBottomWidth: 1, borderLeftWidth: 1 },
          { bottom: 10, right: 10, borderBottomWidth: 1, borderRightWidth: 1 },
        ] as const).map((c, i) => (
          <div
            key={i}
            aria-hidden
            style={{
              position: 'absolute', width: 16, height: 16, pointerEvents: 'none',
              borderStyle: 'solid', borderColor: stock.edge, borderWidth: 0,
              ...c,
            }}
          />
        ))}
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
          border: 0, borderTop: `1px solid ${stock.ink}`, opacity: level.rule,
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
                {dish.title}
                {/* 17px, not 12. The artwork sits inside a 24-unit frame, so
                    its optical size is well under the box — and below about
                    16px the spiral's coils and the onion's ridges close up into
                    a grey dot. A lighter stroke keeps it from shouting over a
                    15px dish name. */}
                {dish.shape && (
                  <DishShape shape={dish.shape} size={17} weight={0.9} style={{ marginLeft: 6, verticalAlign: '-0.12em' }} />
                )}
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

      {showKey && (sharedLine || usedMarks.size > 0) && (
        <div
          style={{
            marginTop: 22, paddingTop: 11, borderTop: `1px solid ${stock.edge}`,
            fontSize: 8.5, letterSpacing: '0.08em', color: 'var(--faint)', textAlign: 'left', lineHeight: 1.75,
          }}
        >
          {sharedLine && (
            <div style={{ marginBottom: usedMarks.size ? 5 : 0 }}>
              EVERYTHING CONTAINS {sharedLine.toUpperCase()}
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
