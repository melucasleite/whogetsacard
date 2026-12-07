/** An envelope closed with a gold seal. */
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
      {/* The halo keeps the seal clear of the flap lines at small sizes. */}
      <circle
        cx="16"
        cy="17.5"
        r="3.6"
        fill="var(--gold)"
        stroke="var(--surface)"
        strokeWidth="1.6"
      />
    </svg>
  );
}

export default function Logo({
  size = 28,
  compact = false,
}: {
  size?: number;
  /** Only the envelope on a phone, where the header also holds the menu. */
  compact?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span
        className={`font-display text-[1.3rem] font-semibold tracking-tight whitespace-nowrap text-ink ${compact ? "hidden sm:inline" : ""}`}
      >
        Who Gets a Card
      </span>
    </span>
  );
}
