"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import type { InviteKind } from "@/lib/invites/address";
import InviteDialog, { ShareLink } from "./InviteDialog";
import { getInviteLink, revokeInvite } from "./invite-actions";

export function NewInviteButton({
  kind,
  defaultCountry,
  defaultSender,
  onInvitesTab,
}: {
  kind: InviteKind;
  defaultCountry?: string;
  defaultSender?: string;
  onInvitesTab?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => setOpen(true)}
      >
        {kind === "address" ? "Collect an address" : "Invite a teammate"}
      </button>
      {open ? (
        <InviteDialog
          kind={kind}
          defaultCountry={defaultCountry}
          defaultSender={defaultSender}
          onClose={() => setOpen(false)}
          showInvitesLink={!onInvitesTab}
        />
      ) : null}
    </>
  );
}

export function ManageInvite({ id, kind }: { id: string; kind: InviteKind }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");

  async function manage(action: "link" | "revoke") {
    if (action === "revoke" && !window.confirm("Revoke this invitation link?"))
      return;
    setBusy(true);
    setError("");
    try {
      const result = await (action === "link"
        ? getInviteLink(id, kind)
        : revokeInvite(id));
      if (!result.ok) setError(result.error);
      else if (result.data)
        setUrl(new URL(result.data, window.location.origin).href);
    } catch {
      setError("The invitation couldn’t be updated. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="text-sm">
      <div className="flex gap-3">
        <button
          type="button"
          className="font-semibold text-blue hover:underline"
          disabled={busy}
          onClick={() => manage("link")}
        >
          Get link
        </button>
        <button
          type="button"
          className="text-muted hover:text-bad hover:underline"
          disabled={busy}
          onClick={() => manage("revoke")}
        >
          Revoke
        </button>
      </div>
      {error ? (
        <p className="mt-1 text-xs text-bad" role="alert">
          {error}
        </p>
      ) : null}
      {url ? (
        <Modal
          title="Share invitation"
          onClose={() => setUrl("")}
          className="max-w-lg"
        >
          <ShareLink url={url} />
        </Modal>
      ) : null}
    </div>
  );
}
