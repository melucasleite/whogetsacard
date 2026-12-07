"use client";

import Link from "next/link";
import { useState } from "react";
import Modal from "@/components/Modal";
import { COUNTRIES } from "@/lib/address/rules";
import { SENDER_MAX, type InviteKind } from "@/lib/invites/address";
import {
  countryInviteLanguage,
  INVITE_LANGUAGES,
  type InviteLocale,
} from "@/lib/invites/locales";
import type { Person } from "@/lib/people";
import { projectPath } from "@/lib/projects";
import { createInvite } from "./invite-actions";

export function ShareLink({ url }: { url: string }) {
  const [message, setMessage] = useState("");
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">
        Invitation link
        <input
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
          className="field mt-1.5"
        />
      </label>
      <button
        type="button"
        className="btn btn-quiet"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setMessage("Link copied.");
          } catch {
            setMessage("Select the invitation link above to copy it.");
          }
        }}
      >
        Copy link
      </button>
      <span role="status" className="ml-3 text-sm text-muted">
        {message}
      </span>
    </div>
  );
}

export default function InviteDialog({
  kind,
  defaultCountry = "US",
  defaultSender = "",
  recipient,
  onClose,
  showInvitesLink = true,
}: {
  kind: InviteKind;
  defaultCountry?: string;
  /** Who the request is from, until the sender types something else. */
  defaultSender?: string;
  recipient?: Person;
  onClose: () => void;
  showInvitesLink?: boolean;
}) {
  const [country, setCountry] = useState(defaultCountry);
  const [locale, setLocale] = useState<InviteLocale>(
    countryInviteLanguage(defaultCountry),
  );
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const title =
    kind === "team"
      ? "Invite a teammate"
      : recipient
        ? "Request an updated address"
        : "Collect an address";

  return (
    <Modal title={title} onClose={onClose} className="max-w-lg">
      {url ? (
        <div className="space-y-5">
          <p className="text-sm text-muted">
            This link can be used once and expires in 30 days.
          </p>
          <ShareLink url={url} />
          {showInvitesLink ? (
            <Link
              href={projectPath(undefined, "invites")}
              onClick={onClose}
              className="text-sm font-semibold text-blue hover:underline"
            >
              View invites
            </Link>
          ) : null}
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setError("");
            setBusy(true);
            try {
              const result = await createInvite({
                kind,
                country,
                locale,
                recipient: recipient?.id,
                sender: String(form.get("sender") ?? ""),
                label: recipient?.name ?? String(form.get("label") ?? ""),
              });
              if (result.ok)
                setUrl(new URL(result.data, window.location.origin).href);
              else setError(result.error);
            } catch {
              setError("The invitation couldn’t be created. Try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <p className="text-sm leading-relaxed text-muted">
            {kind === "team"
              ? "Anyone with the link can join once and edit this address book after signing in."
              : recipient
                ? `The address submitted through this one-time link updates ${recipient.name}’s existing entry.`
                : "The recipient can submit their address through this one-time link without an account."}
          </p>
          {recipient ? null : (
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {kind === "team" ? "Teammate’s name" : "Recipient’s name"}
              <input className="field" name="label" maxLength={200} required />
            </label>
          )}
          {kind === "address" ? (
            <>
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                From
                <input
                  className="field"
                  name="sender"
                  maxLength={SENDER_MAX}
                  defaultValue={defaultSender}
                  placeholder="Your name, as they know you"
                />
                <span className="text-xs leading-relaxed font-normal text-muted">
                  The page behind the link says it is for a{" "}
                  {new Date().getUTCFullYear()} holiday card, who it is from and
                  who it is for.
                </span>
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                Destination country
                <select
                  className="field"
                  value={country}
                  onChange={(event) => {
                    setCountry(event.target.value);
                    setLocale(countryInviteLanguage(event.target.value));
                  }}
                >
                  {COUNTRIES.map(([code, name]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                Form language
                <select
                  className="field"
                  value={locale}
                  onChange={(event) =>
                    setLocale(event.target.value as InviteLocale)
                  }
                >
                  {INVITE_LANGUAGES.map(([code, name]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : null}
          {error ? (
            <p className="text-sm text-bad" role="alert">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            className="btn btn-primary self-start"
            disabled={busy}
          >
            {busy ? "Creating…" : "Create link"}
          </button>
        </form>
      )}
    </Modal>
  );
}
