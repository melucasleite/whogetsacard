"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Envelope, {
  ENVELOPE_STYLES,
  type EnvelopeStyle,
} from "@/components/Envelope";
import Modal from "@/components/Modal";
import { formatEnvelope, type Address } from "@/lib/address/format";
import { COUNTRIES } from "@/lib/address/rules";
import type { Settings } from "@/lib/people";
import { saveSettings } from "./actions";

/** A made-up recipient, so the preview has somebody to be addressed to. */
const SAMPLE: Address = {
  name: "The Cohen Family",
  country: "US",
  line1: "284 Prospect Park West",
  line2: "Apt 4B",
  neighborhood: "",
  city: "Brooklyn",
  region: "NY",
  postal_code: "11215",
};

/** What goes on every envelope: who it is from, and how it is lettered. */
export default function SettingsDialog({
  settings,
  project,
  onClose,
}: {
  project?: string;
  settings: Settings;
  onClose: () => void;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Settings>(settings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await saveSettings(draft, project);
    if (!result.ok) {
      setBusy(false);
      return setError(result.error);
    }
    // The address book was rendered with the old settings.
    router.refresh();
    onClose();
  }

  return (
    <Modal title="Settings" onClose={onClose} className="max-w-3xl">
      <form
        onSubmit={save}
        className="grid gap-x-8 gap-y-6 md:grid-cols-[1fr_auto]"
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="sent-from" className="text-sm font-medium">
              Sent from
            </label>
            <textarea
              id="sent-from"
              rows={4}
              maxLength={400}
              placeholder={
                "The Rosen Family\n12 Maple Street\nBrooklyn, NY 11215"
              }
              value={draft.return_address}
              onChange={(e) =>
                setDraft({ ...draft, return_address: e.target.value })
              }
              aria-describedby="sent-from-note"
              className="field h-auto resize-none py-2.5 leading-snug"
            />
            <p
              id="sent-from-note"
              className="text-xs leading-relaxed text-muted"
            >
              Your name and address, up to five lines. It prints small in the
              top left corner of every envelope. If you mail cards abroad, put
              your country on the last line. Leave it empty to print none.
            </p>
          </div>

          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Mailing from
            <select
              value={draft.from_country}
              onChange={(e) =>
                setDraft({ ...draft, from_country: e.target.value })
              }
              className="field"
            >
              {COUNTRIES.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
            <span className="text-xs leading-relaxed font-normal text-muted">
              Cards leaving this country get the destination country on the last
              line.
            </span>
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Lettering
            <select
              value={draft.envelope_style}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  envelope_style: e.target.value as EnvelopeStyle,
                })
              }
              className="field"
            >
              {ENVELOPE_STYLES.map((style) => (
                <option key={style.id} value={style.id}>
                  {style.label}: {style.hint.toLowerCase()}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium">On the envelope</p>
          <div className="self-start overflow-hidden rounded-lg border border-line shadow-paper [zoom:0.44] sm:[zoom:0.5]">
            <Envelope
              lines={formatEnvelope(SAMPLE, draft.from_country)}
              style={draft.envelope_style}
              returnAddress={draft.return_address}
              size={{
                width: draft.envelope_width,
                height: draft.envelope_height,
              }}
            />
          </div>
          <p className="text-xs leading-relaxed text-muted">
            A sample card. The Cohens are made up.
          </p>
        </div>

        <div className="-mx-6 -mb-6 flex flex-wrap items-center gap-3 border-t border-line bg-bg px-6 py-4 md:col-span-2">
          <button type="submit" disabled={busy} className="btn btn-primary">
            {busy ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={onClose} className="btn btn-quiet">
            Cancel
          </button>
          {error ? (
            <p className="w-full text-sm text-bad" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
