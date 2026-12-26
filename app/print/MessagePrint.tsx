"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeftIcon } from "@/components/icons";
import { CARD_SIZES, sizeText, type EnvelopeSize } from "@/lib/envelopes";
import { hasBody, type Message, type Recipient } from "@/lib/messages";
import { MESSAGE_PRINT_KEY, parseYear } from "@/lib/people";
import { projectPath } from "@/lib/projects";
import { messageRecipients } from "../people/actions";
import MessageDialog from "../people/MessageDialog";
import { PrintButtons, SizePicker } from "./PrintControls";

type Batch = { people: Recipient[]; year: number };
const fonts = {
  Garamond: "var(--font-garamond), serif",
  Modern: "var(--font-jost), sans-serif",
  Script: "var(--font-script), cursive",
};

export default function MessagePrint({ project }: { project?: string }) {
  const [batch, setBatch] = useState<Batch>();
  const [error, setError] = useState("");
  const [edit, setEdit] = useState<Recipient>();
  const [paper, setPaper] = useState<EnvelopeSize>(CARD_SIZES[0]);
  const [portrait, setPortrait] = useState(false);
  const [font, setFont] = useState<keyof typeof fonts>("Garamond");
  const [points, setPoints] = useState(16);
  const [overflow, setOverflow] = useState<string[] | null>(null);
  const previews = useRef<HTMLDivElement>(null);
  const size = portrait ? { width: paper.height, height: paper.width } : paper;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const saved = JSON.parse(
        sessionStorage.getItem(MESSAGE_PRINT_KEY) ?? "null",
      );
      const year = parseYear(saved?.year);
      if (!year || !Array.isArray(saved?.ids) || !saved.ids.length) {
        setError("Select people in your address book to print messages.");
        return;
      }
      const result = await messageRecipients(saved.ids, year, project);
      if (cancelled) return;
      if (!result.ok) return setError(result.error);
      if (!result.data.length)
        return setError("These people are no longer in this address book.");
      setBatch({ people: result.data, year });
    }
    load().catch(() => {
      if (!cancelled)
        setError(
          "Couldn’t load these messages. Try again from the address book.",
        );
    });
    return () => {
      cancelled = true;
    };
  }, [project]);

  // Scale only the on-screen frame. Keep wrapping and fit checks in print units.
  useEffect(() => {
    const list = previews.current;
    if (!list || !batch) return;
    const resize = new ResizeObserver(([entry]) => {
      list.style.setProperty(
        "--preview-scale",
        String(Math.min(1, entry.contentRect.width / (size.width * 96))),
      );
    });
    resize.observe(list);
    return () => resize.disconnect();
  }, [batch, size.width]);

  useEffect(() => {
    const list = previews.current;
    if (!list || !batch) return;
    let cancelled = false;
    // Force layout so the selected face has started loading before fonts.ready.
    list.getBoundingClientRect();
    document.fonts.ready.then(() => {
      if (cancelled) return;
      const tooLong = [...list.querySelectorAll<HTMLElement>(".message-body")]
        .filter((el) => el.offsetHeight > el.parentElement!.clientHeight)
        .map((el) => el.dataset.name!);
      setOverflow(tooLong);
    });
    return () => {
      cancelled = true;
    };
  }, [batch, paper, portrait, font, points]);

  const ready = batch?.people.filter(hasBody) ?? [];
  const missing = batch?.people.filter((p) => !hasBody(p)) ?? [];
  const year = batch?.year;
  const back = projectPath(project);
  const href = year ? back + (project ? "&" : "?") + "year=" + year : back;

  function sheet(person: Message) {
    return (
      <div
        key={person.id}
        className="message-sheet bg-white text-[#0e0e10] shadow-paper print:shadow-none"
        style={{
          width: size.width + "in",
          height: size.height + "in",
          fontFamily: fonts[font],
          fontSize: points + "pt",
        }}
      >
        <div className="flex h-full flex-col justify-center">
          <div
            className="message-body shrink-0 leading-[1.38] wrap-anywhere whitespace-pre-wrap"
            data-name={person.name}
          >
            {person.body}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-[1180px] gap-8 px-5 py-6 sm:px-8 lg:grid-cols-[19rem_minmax(0,1fr)] print:block print:max-w-none print:p-0">
      <style>{`@page { size: ${size.width}in ${size.height}in; margin: 0; }`}</style>
      <aside className="no-print flex flex-col gap-5 lg:sticky lg:top-6 lg:self-start">
        <Link
          href={href}
          className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-ink"
        >
          <ArrowLeftIcon size={16} />
          Address book
        </Link>
        {batch ? (
          <>
            <div>
              <h1 className="font-display text-3xl font-semibold tracking-tight">
                {ready.length
                  ? `${ready.length} ${ready.length === 1 ? "message" : "messages"}`
                  : "No messages yet"}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {ready.length
                  ? `Use ${sizeText(paper)} paper, no margins and 100% scale. Only the message text prints.`
                  : `Write a message for someone in your selection for ${year}.`}
              </p>
            </div>
            {missing.length ? (
              <details
                open={ready.length === 0}
                className="rounded-field border border-line bg-gold-soft/60 p-3 text-sm"
              >
                <summary className="cursor-pointer font-semibold">
                  {missing.length} skipped · No {year} message
                </summary>
                <div className="mt-2 max-h-40 overflow-auto">
                  {missing.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="block py-1 text-left text-blue hover:underline"
                      onClick={() => setEdit(p)}
                    >
                      Write for {p.name}
                    </button>
                  ))}
                </div>
              </details>
            ) : null}
            {overflow?.length ? (
              <p
                role="alert"
                className="max-h-40 overflow-auto rounded-field bg-bad/6 p-3 text-sm text-bad"
              >
                The message for {overflow.join(", ")} is too long for this card.
                Edit the text, reduce the text size or choose a larger card.
              </p>
            ) : null}
            {ready.length ? (
              <>
                <PrintButtons
                  messages
                  count={ready.length}
                  size={size}
                  disabled={!overflow || overflow.length > 0 || !!edit}
                >
                  {ready.map(sheet)}
                </PrintButtons>
                <SizePicker card size={paper} onChange={setPaper} />
                <label className="text-sm font-medium">
                  Orientation
                  <select
                    className="field mt-1.5"
                    value={portrait ? "portrait" : "landscape"}
                    onChange={(e) => setPortrait(e.target.value === "portrait")}
                  >
                    <option value="landscape">Landscape</option>
                    <option value="portrait">Portrait</option>
                  </select>
                </label>
                <div className="grid grid-cols-[1fr_7rem] gap-3 text-sm font-medium">
                  <label>
                    Lettering
                    <select
                      className="field mt-1.5"
                      value={font}
                      onChange={(e) =>
                        setFont(e.target.value as keyof typeof fonts)
                      }
                    >
                      {Object.keys(fonts).map((f) => (
                        <option key={f}>{f}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Text size
                    <select
                      className="field mt-1.5"
                      value={points}
                      onChange={(e) => setPoints(Number(e.target.value))}
                    >
                      {[10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28].map(
                        (n) => (
                          <option key={n} value={n}>
                            {n} pt
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                </div>
              </>
            ) : (
              <button className="btn btn-primary" disabled>
                Print messages
              </button>
            )}
          </>
        ) : (
          <p role="status">{error || "Getting messages ready…"}</p>
        )}
      </aside>
      <div
        ref={previews}
        className={`min-w-0 space-y-6 print:space-y-0 ${edit || overflow?.length ? "no-print" : ""}`}
      >
        {ready.map((p) => (
          <article
            key={p.id}
            className="message-frame mx-auto"
            style={
              {
                "--sheet-width": size.width + "in",
                "--sheet-height": size.height + "in",
              } as React.CSSProperties
            }
          >
            <div className="no-print mb-2 flex items-center justify-between gap-2 text-sm">
              <h2 className="truncate font-semibold">
                {p.name}
                {p.signer && (
                  <span className="font-normal text-muted">
                    {" "}
                    · Signer: {p.signer}
                  </span>
                )}
              </h2>
              <button
                type="button"
                className="shrink-0 font-semibold text-blue hover:underline"
                onClick={() => setEdit(p)}
              >
                Edit message
              </button>
            </div>
            <div className="message-page">{sheet(p)}</div>
          </article>
        ))}
      </div>
      {edit && batch ? (
        <div className="no-print">
          <MessageDialog
            people={[edit]}
            project={project}
            season={batch.year}
            onClose={() => setEdit(undefined)}
            onSaved={(person) =>
              setBatch({
                ...batch,
                people: batch.people.map((p) =>
                  p.id === person.id ? person : p,
                ),
              })
            }
          />
        </div>
      ) : null}
    </div>
  );
}
