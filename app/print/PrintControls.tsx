import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { DownloadIcon, PrinterIcon } from "@/components/icons";
import {
  CARD_SIZES,
  ENVELOPE_SIZES,
  MAX_SIDE,
  MIN_SIDE,
  fromInches,
  presetFor,
  sizeText,
  toInches,
  type EnvelopeSize,
} from "@/lib/envelopes";
import { sheetsToPdf } from "./envelope-pdf";

/** Render full-size sheets for PDF measurement only while exporting. */
export function PrintButtons({
  size,
  count,
  children,
  messages = false,
  disabled = false,
  onDownloaded,
}: {
  size: EnvelopeSize;
  count: number;
  children: React.ReactNode;
  messages?: boolean;
  disabled?: boolean;
  onDownloaded?: () => void;
}) {
  // While the PDF is being made: how many pages are in it so far.
  const [pdf, setPdf] = useState<number | null>(null);
  const [pdfError, setPdfError] = useState("");
  const sheets = useRef<HTMLDivElement>(null);
  async function downloadPdf() {
    setPdfError("");
    // Put the full-size copies on the page: the PDF is measured from them.
    flushSync(() => setPdf(0));
    try {
      const blob = await sheetsToPdf(
        [...(sheets.current?.children ?? [])] as HTMLElement[],
        size,
        { title: messages ? "Messages" : "Envelopes", onProgress: setPdf },
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = messages ? "messages.pdf" : "envelopes.pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      onDownloaded?.();
    } catch (error) {
      setPdfError(
        error instanceof Error ? error.message : "The PDF could not be made.",
      );
    } finally {
      setPdf(null);
    }
  }

  return (
    <>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => window.print()}
          disabled={disabled || pdf !== null}
          className="btn btn-primary"
        >
          <PrinterIcon />
          {messages ? "Print messages" : "Print"}
        </button>
        <button
          type="button"
          onClick={downloadPdf}
          disabled={disabled || pdf !== null}
          className="btn btn-quiet"
        >
          <DownloadIcon />
          {pdf === null ? "Download PDF" : `Making the PDF… ${pdf} of ${count}`}
        </button>
        {pdfError ? (
          <p role="alert" className="text-sm text-bad">
            {pdfError}
          </p>
        ) : (
          <p className="text-xs leading-relaxed text-muted">
            The PDF has one {messages ? "message" : "envelope"} per page, each
            page {sizeText(size)}. Print it at 100%, not scaled to fit.
          </p>
        )}
      </div>

      {pdf !== null ? (
        <div
          ref={sheets}
          aria-hidden
          className="no-print pointer-events-none invisible fixed top-0 left-0 size-0 overflow-hidden"
        >
          {children}
        </div>
      ) : null}
    </>
  );
}

type Unit = "in" | "mm";

/** A preset, or any two sides typed in inches or millimetres. */
export function SizePicker({
  card = false,
  size,
  onChange,
}: {
  card?: boolean;
  size: EnvelopeSize;
  onChange: (size: EnvelopeSize) => void;
}) {
  const sizes = card ? CARD_SIZES : ENVELOPE_SIZES;
  const preset = presetFor(size, sizes);
  const [custom, setCustom] = useState(!preset);
  const [unit, setUnit] = useState<Unit>("in");
  // What is typed, which is not always a size yet ("5." on the way to "5.5").
  const [typed, setTyped] = useState(() => sides(size, "in"));

  const inRange = (value: number) => value >= MIN_SIDE && value <= MAX_SIDE;
  const short = toInches(Number(typed.short), unit);
  const long = toInches(Number(typed.long), unit);
  const valid = inRange(short) && inRange(long);

  function type(next: { short: string; long: string }, nextUnit = unit) {
    setTyped(next);
    const a = toInches(Number(next.short), nextUnit);
    const b = toInches(Number(next.long), nextUnit);
    // The long side is the width, whichever box it was typed in.
    if (inRange(a) && inRange(b)) {
      onChange({ width: Math.max(a, b), height: Math.min(a, b) });
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        {card ? "Card size" : "Envelope size"}
        <select
          value={custom ? "custom" : (preset?.id ?? "custom")}
          onChange={(e) => {
            const picked = sizes.find((s) => s.id === e.target.value);
            setCustom(!picked);
            if (picked) {
              onChange({ width: picked.width, height: picked.height });
            } else {
              setTyped(sides(size, unit));
            }
          }}
          className="field"
        >
          {sizes.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name ? s.name + " · " : ""}
              {s.note}
            </option>
          ))}
          <option value="custom">Custom size…</option>
        </select>
      </label>
      {custom ? (
        <>
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-xs font-medium text-muted">
            <label className="flex flex-col gap-1">
              Short side
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={typed.short}
                onChange={(e) => type({ ...typed, short: e.target.value })}
                className="field px-2.5 text-ink"
              />
            </label>
            <label className="flex flex-col gap-1">
              Long side
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={typed.long}
                onChange={(e) => type({ ...typed, long: e.target.value })}
                className="field px-2.5 text-ink"
              />
            </label>
            <div className="flex flex-col gap-1">
              <span aria-hidden>Unit</span>
              <select
                aria-label="Unit"
                value={unit}
                onChange={(e) => {
                  const next = e.target.value as Unit;
                  setUnit(next);
                  setTyped(sides(size, next));
                }}
                className="field w-auto px-2 text-ink"
              >
                <option value="in">in</option>
                <option value="mm">mm</option>
              </select>
            </div>
          </div>
          {valid ? null : (
            <p className="text-xs leading-relaxed text-bad" role="alert">
              Each side has to be between {fromInches(MIN_SIDE, unit)} and{" "}
              {fromInches(MAX_SIDE, unit)} {unit}.
            </p>
          )}
        </>
      ) : null}
    </div>
  );
}

const sides = (size: EnvelopeSize, unit: Unit) => ({
  short: String(fromInches(size.height, unit)),
  long: String(fromInches(size.width, unit)),
});
