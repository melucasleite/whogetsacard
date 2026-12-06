import type { EnvelopeLine } from "@/lib/address/format";
import { letteringScale, type EnvelopeSize } from "@/lib/envelopes";

export const ENVELOPE_STYLES = [
  { id: "classic", label: "Garamond", hint: "Bookish serif" },
  {
    id: "script",
    label: "Script name",
    hint: "Calligraphy name, serif address",
  },
  { id: "modern", label: "Modern", hint: "Spaced sans" },
] as const;

export type EnvelopeStyle = (typeof ENVELOPE_STYLES)[number]["id"];

/**
 * One envelope at real size: 7.25 x 5.25 in unless a size is given. Only the recipient's name takes
 * the decorative face; the address lines stay in a plain text face so a mail
 * carrier (or a sorting machine) can read them.
 */
export default function Envelope({
  lines,
  style,
  returnAddress,
  size,
  className = "",
}: {
  lines: EnvelopeLine[];
  style: EnvelopeStyle;
  returnAddress?: string;
  size?: EnvelopeSize;
  className?: string;
}) {
  const vars = size
    ? ({
        "--env-w": `${size.width}in`,
        "--env-h": `${size.height}in`,
        "--env-scale": letteringScale(size),
      } as React.CSSProperties)
    : undefined;
  return (
    <div className={`envelope env-${style} ${className}`} style={vars}>
      {returnAddress?.trim() ? (
        <div className="envelope-return">{returnAddress.trim()}</div>
      ) : null}
      <div className="envelope-to">
        {lines.map((line, i) => (
          <div
            key={i}
            className={
              line.kind === "name"
                ? "envelope-name"
                : line.kind === "country"
                  ? "envelope-line envelope-country"
                  : "envelope-line"
            }
          >
            {line.text}
          </div>
        ))}
      </div>
    </div>
  );
}
