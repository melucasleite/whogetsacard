"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Envelope, {
  ENVELOPE_STYLES,
  type EnvelopeStyle,
} from "@/components/Envelope";
import {
  ArrowLeftIcon,
  CheckIcon,
  DownloadIcon,
  PrinterIcon,
} from "@/components/icons";
import { formatEnvelope } from "@/lib/address/format";
import { COUNTRIES } from "@/lib/address/rules";
import {
  ENVELOPE_SIZES,
  MAX_SIDE,
  MIN_SIDE,
  fromInches,
  presetFor,
  sizeLabel,
  sizeText,
  toInches,
  type EnvelopeSize,
} from "@/lib/envelopes";
import {
  DEFAULT_SETTINGS,
  PRINT_KEY,
  parseYear,
  type Person,
  type Settings,
} from "@/lib/people";
import { projectPath } from "@/lib/projects";
import { markPrinted, peopleForPrint, saveSettings } from "../people/actions";
import { envelopesToPdf } from "./envelope-pdf";

type State =
  | { kind: "loading" }
  | { kind: "empty" }
  | { kind: "error"; message: string }
  | { kind: "ready"; people: Person[] };

export default function PrintView({
  project,
  messages,
}: {
  project?: string;
  messages: boolean;
}) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [printed, setPrinted] = useState(false);
  const [marked, setMarked] = useState<"" | "busy" | "done">("");
  // While the PDF is being made: how many envelopes are in it so far.
  const [pdf, setPdf] = useState<number | null>(null);
  const [pdfError, setPdfError] = useState("");
  const sheets = useRef<HTMLDivElement>(null);
  // The year that was on screen in the address book. 0 is this year.
  const [year, setYear] = useState(0);
  const opened = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The address book leaves the selected ids in sessionStorage on its way here.
  useEffect(() => {
    let cancelled = false;
    async function load(): Promise<State> {
      let saved: { ids?: unknown; year?: unknown } = {};
      try {
        saved = JSON.parse(sessionStorage.getItem(PRINT_KEY) ?? "{}") ?? {};
      } catch {}
      const { ids } = saved;
      if (!Array.isArray(ids) || ids.length === 0) return { kind: "empty" };
      if (!cancelled) setYear(parseYear(saved.year));
      const result = await peopleForPrint(ids, project, parseYear(saved.year));
      if (!result.ok) return { kind: "error", message: result.error };
      if (!cancelled) setSettings(result.data.settings);
      return result.data.people.length
        ? { kind: "ready", people: result.data.people }
        : { kind: "empty" };
    }
    load().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, [project]);

  // Open the print dialog as soon as the envelopes and their fonts are ready.
  useEffect(() => {
    if (messages || state.kind !== "ready" || opened.current) return;
    opened.current = true;
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (!cancelled) setTimeout(() => window.print(), 150);
    });
    return () => {
      cancelled = true;
    };
  }, [state.kind, messages]);

  useEffect(() => {
    const done = () => setPrinted(true);
    window.addEventListener("afterprint", done);
    return () => window.removeEventListener("afterprint", done);
  }, []);

  // Envelope settings are saved to the account so next year starts from them.
  function update(patch: Partial<Settings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveSettings(next, project), 600);
  }

  if (state.kind !== "ready") {
    return (
      <div className="mx-auto max-w-md px-5 pt-[18vh] text-center">
        <p className="font-display text-3xl font-semibold tracking-tight">
          {state.kind === "loading"
            ? "Getting ready to print…"
            : state.kind === "empty"
              ? "Nothing to print yet"
              : "That didn't load"}
        </p>
        {state.kind !== "loading" ? (
          <>
            <p className="mt-3 leading-relaxed text-muted">
              {state.kind === "empty"
                ? "Tick the people you want in your address book, then choose a print job."
                : state.message}
            </p>
            <Link href={projectPath(project)} className="btn btn-primary mt-7">
              Back to the address book
            </Link>
          </>
        ) : null}
      </div>
    );
  }

  const { people } = state;
  if (messages) {
    const cards = people.filter((p) => p.message.trim());
    return (
      <div className="mx-auto max-w-3xl p-6 print:max-w-none print:p-0">
        <header className="no-print mb-6">
          <Link
            className="text-blue"
            href={projectPath(project) + (project ? "&" : "?") + "year=" + year}
          >
            ← Address book
          </Link>
          <h1 className="mt-6 font-display text-3xl">Card messages · {year}</h1>
          <p className="my-3">
            {cards.length} of {people.length} selected cards have messages. Each
            message starts on a new page. Names and signer labels stay off the
            page.
          </p>
          <button
            className="btn btn-primary"
            disabled={!cards.length}
            onClick={() => window.print()}
          >
            Print messages
          </button>
        </header>
        {cards.map((p) => (
          <article
            key={p.id}
            className="mb-5 rounded-card bg-white p-6 print:mb-0 print:break-before-page print:first-of-type:break-before-auto print:p-0"
          >
            <h2 className="no-print mb-4 text-sm text-muted">
              {p.name}
              {p.signer && " · Signer: " + p.signer}
            </h2>
            <p className="whitespace-pre-wrap font-display text-xl leading-relaxed [overflow-wrap:anywhere]">
              {p.message}
            </p>
          </article>
        ))}
      </div>
    );
  }
  const count = people.length;
  const size: EnvelopeSize = {
    width: settings.envelope_width,
    height: settings.envelope_height,
  };
  const noStreet = people.filter((p) => !p.line1.trim());

  async function markAll() {
    setMarked("busy");
    const result = await markPrinted(
      people.map((p) => p.id),
      true,
      year || undefined,
      project,
    );
    setMarked(result.ok ? "done" : "");
  }

  async function downloadPdf() {
    setPdfError("");
    // Put the full-size copies on the page: the PDF is measured from them.
    flushSync(() => setPdf(0));
    try {
      const blob = await envelopesToPdf(
        [...(sheets.current?.children ?? [])] as HTMLElement[],
        size,
        { title: "Envelopes", onProgress: setPdf },
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "envelopes.pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setPrinted(true);
    } catch (error) {
      setPdfError(
        error instanceof Error ? error.message : "The PDF could not be made.",
      );
    } finally {
      setPdf(null);
    }
  }

  return (
    <div className="mx-auto grid max-w-[1180px] gap-8 px-5 py-6 sm:px-8 lg:grid-cols-[19rem_1fr] print:block print:max-w-none print:p-0">
      {/* One envelope per page, edge to edge. */}
      <style>{`@page { size: ${size.width}in ${size.height}in; margin: 0; }`}</style>

      <aside className="no-print flex flex-col gap-5 lg:sticky lg:top-6 lg:self-start">
        <Link
          href={projectPath(project)}
          className="inline-flex items-center gap-2 text-sm font-medium text-muted transition-colors hover:text-ink"
        >
          <ArrowLeftIcon size={16} />
          Address book
        </Link>
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            {count} {count === 1 ? "envelope" : "envelopes"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            In the print dialog, pick the {sizeLabel(size)} paper size, margins
            None and scale 100%.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="btn btn-primary"
          >
            <PrinterIcon />
            Print
          </button>
          <button
            type="button"
            onClick={downloadPdf}
            disabled={pdf !== null}
            className="btn btn-quiet"
          >
            <DownloadIcon />
            {pdf === null
              ? "Download PDF"
              : `Making the PDF… ${pdf} of ${count}`}
          </button>
          {pdfError ? (
            <p role="alert" className="text-sm text-bad">
              {pdfError}
            </p>
          ) : (
            <p className="text-xs leading-relaxed text-muted">
              The PDF has one envelope a page, each page {sizeText(size)}. Print
              it at 100%, not scaled to fit.
            </p>
          )}
        </div>

        {printed ? (
          <div className="rounded-card border border-line bg-gold-soft/60 p-4 text-sm">
            {marked === "done" ? (
              <p className="flex items-center gap-2 font-medium">
                <CheckIcon size={16} />
                Marked as printed.
              </p>
            ) : (
              <>
                <p className="font-medium">Did they come out right?</p>
                <button
                  type="button"
                  onClick={markAll}
                  disabled={marked === "busy"}
                  className="btn btn-quiet mt-3 h-9 w-full"
                >
                  {marked === "busy"
                    ? "Marking…"
                    : `Mark ${count === 1 ? "this one" : `all ${count}`} as printed`}
                </button>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {year ? `Counts as a ${year} card. ` : ""}Mark them as sent in
                  the address book once they are signed and in the post.
                </p>
              </>
            )}
          </div>
        ) : null}

        {noStreet.length ? (
          <p className="rounded-card border border-bad/30 bg-bad/6 p-4 text-sm leading-relaxed text-bad">
            No street address for {noStreet.map((p) => p.name).join(", ")}.
          </p>
        ) : null}

        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Sent from
          <textarea
            rows={4}
            maxLength={400}
            placeholder={
              "The Rosen Family\n12 Maple Street\nBrooklyn, NY 11215"
            }
            value={settings.return_address}
            onChange={(e) => update({ return_address: e.target.value })}
            className="field h-auto resize-none py-2.5 leading-snug"
          />
          <span className="text-xs leading-relaxed font-normal text-muted">
            Your name and address, printed small in the top left corner. Leave
            it empty to print none.
          </span>
        </label>

        <SizePicker
          size={size}
          onChange={(next) =>
            update({ envelope_width: next.width, envelope_height: next.height })
          }
        />

        <fieldset>
          <legend className="text-sm font-medium">Lettering</legend>
          <div className="mt-2 flex flex-col gap-2">
            {ENVELOPE_STYLES.map((style) => (
              <label
                key={style.id}
                className={`flex cursor-pointer items-center gap-3 rounded-field border bg-surface px-3.5 py-2.5 text-sm transition-colors ${
                  settings.envelope_style === style.id
                    ? "border-blue ring-2 ring-blue/15"
                    : "border-line hover:border-muted"
                }`}
              >
                <input
                  type="radio"
                  name="style"
                  checked={settings.envelope_style === style.id}
                  onChange={() =>
                    update({ envelope_style: style.id as EnvelopeStyle })
                  }
                  className="accent-(--blue)"
                />
                <span>
                  <span className="font-semibold">{style.label}</span>
                  <span className="block text-xs text-muted">{style.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Mailing from
          <select
            value={settings.from_country}
            onChange={(e) => update({ from_country: e.target.value })}
            className="field"
          >
            {COUNTRIES.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
          <span className="text-xs font-normal leading-relaxed text-muted">
            Cards leaving this country get the destination country on the last
            line.
          </span>
        </label>
      </aside>

      <div className="flex flex-col items-center gap-6 overflow-x-auto pb-10 print:block print:overflow-visible print:p-0">
        {people.map((person) => (
          <Envelope
            key={person.id}
            lines={formatEnvelope(person, settings.from_country)}
            style={settings.envelope_style}
            returnAddress={settings.return_address}
            size={size}
            className="rounded-md shadow-paper [zoom:0.5] sm:[zoom:0.8] xl:[zoom:1]"
          />
        ))}
      </div>

      {/* The envelopes again at full size, out of sight, while the PDF is
          made: the ones above are scaled to fit the screen. */}
      {pdf !== null ? (
        <div
          ref={sheets}
          aria-hidden
          className="no-print pointer-events-none invisible fixed top-0 left-0 size-0 overflow-hidden"
        >
          {people.map((person) => (
            <Envelope
              key={person.id}
              lines={formatEnvelope(person, settings.from_country)}
              style={settings.envelope_style}
              returnAddress={settings.return_address}
              size={size}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

type Unit = "in" | "mm";

/** A preset, or any two sides typed in inches or millimetres. */
function SizePicker({
  size,
  onChange,
}: {
  size: EnvelopeSize;
  onChange: (size: EnvelopeSize) => void;
}) {
  const preset = presetFor(size);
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
        Envelope size
        <select
          value={custom ? "custom" : (preset?.id ?? "custom")}
          onChange={(e) => {
            const picked = ENVELOPE_SIZES.find((s) => s.id === e.target.value);
            setCustom(!picked);
            if (picked) {
              onChange({ width: picked.width, height: picked.height });
            } else {
              setTyped(sides(size, unit));
            }
          }}
          className="field"
        >
          {ENVELOPE_SIZES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.note}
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
