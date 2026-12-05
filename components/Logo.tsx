/** An envelope sealed with a small gold star. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <rect
        x="3"
        y="7"
        width="26"
        height="19"
        rx="3"
        fill="var(--surface)"
        stroke="var(--blue)"
        strokeWidth="1.8"
      />
      <path
        d="M4 9.5 16 18l12-8.5"
        stroke="var(--blue)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* The halo keeps the star clear of the flap lines at small sizes. */}
      <g
        fill="var(--surface)"
        stroke="var(--surface)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      >
        <path d="M16 12.2 20.2 19.4h-8.4z" />
        <path d="M16 21.8 11.8 14.6h8.4z" />
      </g>
      <g fill="var(--gold)">
        <path d="M16 12.2 20.2 19.4h-8.4z" />
        <path d="M16 21.8 11.8 14.6h8.4z" />
      </g>
    </svg>
  );
}

export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="font-display text-[1.3rem] font-semibold tracking-tight text-ink">
        Mintedcards
      </span>
    </span>
  );
}
