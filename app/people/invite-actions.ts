"use server";

import { refresh } from "next/cache";
import { COUNTRIES } from "@/lib/address/rules";
import {
  inviteAddressFields,
  invitePath,
  SENDER_MAX,
  type InviteKind,
} from "@/lib/invites/address";
import { isInviteLocale } from "@/lib/invites/locales";
import { UUID } from "@/lib/projects";
import { createClient } from "@/lib/supabase/server";
import type { Result } from "./actions";

export async function createInvite(input: {
  kind: InviteKind;
  label: string;
  country?: string;
  locale?: string;
  recipient?: string;
  /** Who the request is from, as the recipient reads it. */
  sender?: string;
}): Promise<Result<string>> {
  const label = String(input?.label ?? "")
    .trim()
    .slice(0, 200);
  const { country, locale, recipient, kind } = input ?? {};
  if (!label && !recipient)
    return { ok: false, error: "Enter a name for the invitation." };
  if (kind !== "address" && kind !== "team")
    return { ok: false, error: "Choose an invitation type." };
  if (recipient && (kind !== "address" || !UUID.test(recipient))) {
    return { ok: false, error: "Choose a person from your address book." };
  }
  if (
    kind === "address" &&
    (!COUNTRIES.some(([code]) => code === country) || !isInviteLocale(locale))
  ) {
    return {
      ok: false,
      error: "Choose a destination country and form language.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_project_invite", {
    invite_kind: kind,
    invite_label: label,
    ...(kind === "address" && country && locale
      ? {
          invite_country: country,
          invite_locale: locale,
          invite_required_fields: inviteAddressFields(country)
            .filter(
              ({ name, required }) =>
                required && name !== "name" && name !== "line1",
            )
            .map(({ name }) => name),
          invite_recipient: recipient,
          invite_sender: String(input.sender ?? "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, SENDER_MAX),
        }
      : {}),
  });

  if (error || !data) {
    const message =
      error?.code === "42501"
        ? "Sign in again to create an invitation."
        : error?.code === "P0002"
          ? "That person is no longer in your address book."
          : error?.code === "23514"
            ? "The daily invitation limit has been reached. Try again tomorrow."
            : "The invitation couldn’t be created. Try again.";
    return { ok: false, error: message };
  }
  refresh();
  return { ok: true, data: invitePath(kind, data) };
}

export async function getInviteLink(
  id: string,
  kind: InviteKind,
): Promise<Result<string>> {
  if (!UUID.test(id) || (kind !== "address" && kind !== "team")) {
    return { ok: false, error: "That invitation link is unavailable." };
  }
  const supabase = await createClient();
  const { data } = await supabase.rpc("copy_project_invite", { invite_id: id });
  return data
    ? { ok: true, data: invitePath(kind, data) }
    : { ok: false, error: "That invitation link is unavailable." };
}

export async function revokeInvite(id: string): Promise<Result> {
  if (!UUID.test(id))
    return { ok: false, error: "That invitation link is unavailable." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("revoke_project_invite", {
    invite_id: id,
  });
  if (error)
    return { ok: false, error: "The link couldn’t be revoked. Try again." };
  refresh();
  return data
    ? { ok: true, data: null }
    : { ok: false, error: "That invitation link is no longer active." };
}
