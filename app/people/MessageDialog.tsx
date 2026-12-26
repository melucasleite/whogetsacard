"use client";

import { useRef, useState } from "react";
import Modal from "@/components/Modal";
import { CheckIcon, PrinterIcon } from "@/components/icons";
import { MESSAGE_MAX } from "@/lib/people";
import { hasBody, type Recipient } from "@/lib/messages";
import { saveMessage } from "./actions";

export default function MessageDialog({
  people,
  project,
  season,
  onClose,
  onPrint,
  onSaved,
}: {
  people: Recipient[];
  project?: string;
  season: number;
  onClose: () => void;
  onSaved?: (person: Recipient) => void;
  onPrint?: (ids: string[]) => void;
}) {
  const [queue, setQueue] = useState(people);
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState(people[0].body ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editor = useRef<HTMLTextAreaElement>(null);
  const person = queue[index];
  const ready = queue.filter(hasBody);
  const changed = draft.trim() !== (person.body ?? "");
  const next = index + 1 < queue.length;

  function canLeave() {
    return (
      !busy &&
      (!changed || window.confirm(`Discard your changes for ${person.name}?`))
    );
  }

  function show(i: number) {
    setIndex(i);
    setDraft(queue[i].body ?? "");
    setError("");
    editor.current?.focus();
  }

  async function save(action: "save" | "next" | "remove" | "print") {
    if (busy) return;
    const remove = action === "remove";
    if (
      remove &&
      !window.confirm(`Remove the saved ${season} message for ${person.name}?`)
    )
      return;
    setError("");
    let updated = queue;
    if (changed || remove) {
      setBusy(true);
      try {
        const result = await saveMessage(
          person.id,
          season,
          remove ? null : draft,
          project,
        );
        if (!result.ok) return setError(result.error);
        updated = queue.map((p) =>
          p.id === person.id ? { ...p, body: result.data } : p,
        );
        onSaved?.(updated[index]);
        setQueue(updated);
        setDraft(result.data ?? "");
      } catch {
        return setError("Couldn’t save. Your draft is still here. Try again.");
      } finally {
        setBusy(false);
      }
    }
    if (action === "next") show(index + 1);
    if (action === "print") onPrint?.(updated.filter(hasBody).map((p) => p.id));
  }

  return (
    <Modal
      title={`${season} card message`}
      className="max-w-xl"
      onClose={onClose}
      canClose={canLeave}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        {queue.length > 1 ? (
          <>
            <label className="flex min-w-0 flex-1 items-center gap-2">
              <span className="shrink-0 text-muted">
                {index + 1} of {queue.length}
              </span>
              <select
                aria-label="Recipient"
                disabled={busy}
                value={index}
                onChange={(e) => {
                  if (canLeave()) show(Number(e.target.value));
                }}
                className="field min-w-0 flex-1 truncate"
              >
                {queue.map((p, i) => (
                  <option key={p.id} value={i}>
                    {p.name}
                    {hasBody(p) ? " ✓" : ""}
                  </option>
                ))}
              </select>
            </label>
            <span className="text-muted">{ready.length} ready</span>
          </>
        ) : (
          <p className="text-base font-semibold wrap-anywhere">
            For {person.name}
          </p>
        )}
      </div>
      {person.signer && (
        <p className="mt-1 text-sm text-muted">Signer · {person.signer}</p>
      )}
      <textarea
        ref={editor}
        autoFocus
        aria-label={`Message for ${person.name}`}
        value={draft}
        readOnly={busy}
        onChange={(e) => {
          setDraft(e.target.value);
          setError("");
        }}
        maxLength={MESSAGE_MAX}
        placeholder={"Dear " + person.name + ",\n\n"}
        className="field mt-4 h-60 resize-y bg-white p-5 font-(family-name:--font-garamond) text-xl leading-snug shadow-paper"
      />
      <div className="mt-1 flex items-start justify-between gap-3 text-xs text-muted">
        <span>
          Only the text you write here prints. Include your greeting and
          signature.
        </span>
        <span className="shrink-0">
          {draft.length} / {MESSAGE_MAX}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span
          role="status"
          className="inline-flex items-center gap-1 font-medium text-blue"
        >
          {busy ? (
            "Saving…"
          ) : changed ? (
            "Unsaved changes"
          ) : person.body ? (
            <>
              <CheckIcon size={16} /> Saved
            </>
          ) : (
            "No message yet"
          )}
        </span>
        {person.body ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => save("remove")}
            className="text-bad hover:underline"
          >
            Remove message
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-bad">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
        {onPrint ? (
          <button
            type="button"
            onClick={() => save("print")}
            disabled={busy || (changed ? !draft.trim() : !ready.length)}
            className="btn btn-quiet mr-auto px-3"
          >
            <PrinterIcon size={16} />
            {changed
              ? "Save & preview"
              : queue.length > 1
                ? `Print ready (${ready.length})`
                : "Print message"}
          </button>
        ) : null}
        {changed ? (
          <button
            type="button"
            disabled={busy || !draft.trim()}
            className={`btn ${next ? "btn-quiet" : "btn-primary"}`}
            onClick={() => save("save")}
          >
            Save
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            className="btn btn-quiet"
            onClick={onClose}
          >
            Done
          </button>
        )}
        {next ? (
          <button
            type="button"
            disabled={busy || (changed && !draft.trim())}
            className="btn btn-primary"
            onClick={() => save("next")}
          >
            {changed ? "Save & next" : "Next"}
          </button>
        ) : null}
      </div>
    </Modal>
  );
}
