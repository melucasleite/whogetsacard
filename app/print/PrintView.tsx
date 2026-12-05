"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Envelope, {
  ENVELOPE_STYLES,
  type EnvelopeStyle,
} from "@/components/Envelope";
import { ArrowLeftIcon, CheckIcon, PrinterIcon } from "@/components/icons";
import { formatEnvelope } from "@/lib/address/format";
import { COUNTRIES } from "@/lib/address/rules";
import {
  DEFAULT_SETTINGS,
  PRINT_KEY,
  type Person,
  type Settings,
} from "@/lib/people";
import { markSent, peopleForPrint, saveSettings } from "../people/actions";

type State =
  | { kind: "loading" }
  | { kind: "empty" }
  | { kind: "error"; message: string }
  | { kind: "ready"; people: Person[] };

export default function PrintView() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [printed, setPrinted] = useState(false);
  const [marked, setMarked] = useState<"" | "busy" | "done">("");
  const opened = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The address book leaves the selected ids in sessionStorage on its way here.
  useEffect(() => {
    let cancelled = false;
    async function load(): Promise<State> {
      let ids: unknown = [];
      try {
        ids = JSON.parse(sessionStorage.getItem(PRINT_KEY) ?? "[]");
      } catch {}
      if (!Array.isArray(ids) || ids.length === 0) return { kind: "empty" };
      const result = await peopleForPrint(ids);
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
  }, []);

  // Open the print dialog as soon as the envelopes and their fonts are ready.
  useEffect(() => {
    if (state.kind !== "ready" || opened.current) return;
    opened.current = true;
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (!cancelled) setTimeout(() => window.print(), 150);
    });
    return () => {
      cancelled = true;
    };
  }, [state.kind]);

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
    saveTimer.current = setTimeout(() => saveSettings(next), 600);
  }

  if (state.kind !== "ready") {
    return (
      <div className="mx-auto max-w-md px-5 pt-[18vh] text-center">
        <p className="font-display text-3xl font-semibold tracking-tight">
          {state.kind === "loading"
            ? "Getting the envelopes ready…"
            : state.kind === "empty"
              ? "Nothing to print yet"
              : "That didn't load"}
        </p>
        {state.kind !== "loading" ? (
          <>
            <p className="mt-3 leading-relaxed text-muted">
              {state.kind === "empty"
                ? "Tick the people you want in your address book, then press Print envelopes."
                : state.message}
            </p>
            <Link href="/people" className="btn btn-primary mt-7">
              Back to the address book
            </Link>
          </>
        ) : null}
      </div>
    );
  }

  const { people } = state;
  const count = people.length;
  const noStreet = people.filter((p) => !p.line1.trim());

  async function markAll() {
    setMarked("busy");
    const result = await markSent(
      people.map((p) => p.id),
      true,
    );
    setMarked(result.ok ? "done" : "");
  }

  return (
    <div className="mx-auto grid max-w-[1180px] gap-8 px-5 py-6 sm:px-8 lg:grid-cols-[19rem_1fr] print:block print:max-w-none print:p-0">
      {/* One envelope per page, edge to edge. */}
      <style>{`@page { size: 7.25in 5.25in; margin: 0; }`}</style>

      <aside className="no-print flex flex-col gap-5 lg:sticky lg:top-6 lg:self-start">
        <Link
          href="/people"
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
            In the print dialog, pick the 5¼ × 7¼ in paper size (A7 envelope),
            margins None and scale 100%.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="btn btn-primary"
        >
          <PrinterIcon />
          Print
        </button>

        {printed ? (
          <div className="rounded-card border border-line bg-gold-soft/60 p-4 text-sm">
            {marked === "done" ? (
              <p className="flex items-center gap-2 font-medium">
                <CheckIcon size={16} />
                Marked as sent.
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
                    : `Mark ${count === 1 ? "this card" : `all ${count}`} as sent`}
                </button>
              </>
            )}
          </div>
        ) : null}

        {noStreet.length ? (
          <p className="rounded-card border border-bad/30 bg-bad/6 p-4 text-sm leading-relaxed text-bad">
            No street address for {noStreet.map((p) => p.name).join(", ")}.
          </p>
        ) : null}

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

        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Return address (optional)
          <textarea
            rows={3}
            maxLength={400}
            placeholder={
              "The Rosen Family\n12 Maple Street\nBrooklyn, NY 11215"
            }
            value={settings.return_address}
            onChange={(e) => update({ return_address: e.target.value })}
            className="field h-auto resize-none py-2.5 leading-snug"
          />
        </label>
      </aside>

      <div className="flex flex-col items-center gap-6 overflow-x-auto pb-10 print:block print:overflow-visible print:p-0">
        {people.map((person) => (
          <Envelope
            key={person.id}
            lines={formatEnvelope(person, settings.from_country)}
            style={settings.envelope_style}
            returnAddress={settings.return_address}
            className="rounded-md shadow-paper [zoom:0.5] sm:[zoom:0.8] xl:[zoom:1]"
          />
        ))}
      </div>
    </div>
  );
}
