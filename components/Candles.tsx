/**
 * A hanukkiah as a progress bar: the eight candles light up as cards go out,
 * and the shamash in the middle burns from the first card on.
 */
export default function Candles({
  sent,
  total,
}: {
  sent: number;
  total: number;
}) {
  const lit = total > 0 ? Math.min(8, Math.floor((sent / total) * 8)) : 0;
  const any = sent > 0;
  // Lit from the right, the way the candles are placed.
  const isLit = (slot: number) => (slot === 4 ? any : slotOrder(slot) < lit);

  return (
    <svg
      viewBox="0 0 180 44"
      className="h-11 w-auto"
      role="img"
      aria-label={`${lit} of 8 candles lit`}
    >
      {Array.from({ length: 9 }, (_, slot) => {
        const shamash = slot === 4;
        const x = 10 + slot * 20;
        const top = shamash ? 12 : 20;
        return (
          <g key={slot}>
            {isLit(slot) ? (
              <path
                d={`M${x} ${top - 10}c3 3.4 3.6 5.6 3.6 7a3.6 3.6 0 0 1-7.2 0c0-1.4.6-3.6 3.6-7z`}
                fill="var(--flame)"
                className="origin-bottom animate-flicker [transform-box:fill-box]"
                style={{ animationDelay: `${slot * -0.37}s` }}
              />
            ) : null}
            <rect
              x={x - 2.5}
              y={top}
              width="5"
              height={38 - top}
              rx="1.5"
              fill={isLit(slot) ? "var(--blue)" : "var(--line)"}
            />
          </g>
        );
      })}
      <rect x="4" y="38" width="172" height="3" rx="1.5" fill="var(--gold)" />
    </svg>
  );
}

/** Slots 8..5 and 3..0 map to candle numbers 0..7, rightmost first. */
function slotOrder(slot: number): number {
  return slot > 4 ? 8 - slot : 7 - slot;
}
