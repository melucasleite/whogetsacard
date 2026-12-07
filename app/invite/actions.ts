"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { normalizePostal } from "@/lib/address/format";
import {
  inviteAddressFields,
  invitePath,
  INVITE_TOKEN,
} from "@/lib/invites/address";
import { projectPath } from "@/lib/projects";
import { createClient } from "@/lib/supabase/server";

type AddressState = "waiting" | "unavailable" | "incomplete" | "retry";

export async function startInvite(token: string): Promise<AddressState> {
  if (!INVITE_TOKEN.test(token)) return "unavailable";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_address_invite", {
    invite_token: token,
  });
  if (error) return "retry";
  if (!data) return "unavailable";
  reloadAddressInvite(token);
}

export async function saveInvitedAddress(
  token: string,
  _previous: AddressState,
  form: FormData,
): Promise<AddressState> {
  if (!INVITE_TOKEN.test(token)) return "unavailable";
  const supabase = await createClient();
  const result = await supabase.rpc("get_project_invite", {
    invite_token: token,
    invite_kind: "address",
  });
  if (result.error) return "retry";
  const [invite] = result.data;
  if (invite?.status === "completed") reloadAddressInvite(token);
  if (invite?.status !== "pending" || !invite.country || !invite.accepted)
    return "unavailable";

  const address: Record<string, string> = {};
  for (const { name, maxLength, required } of inviteAddressFields(
    invite.country,
  )) {
    let value = String(form.get(name) ?? "")
      .replace(/\s+/g, " ")
      .trim();
    if (name === "postal_code") value = normalizePostal(invite.country, value);
    if ((required && !value) || value.length > maxLength) return "incomplete";
    address[name] = value;
  }
  const { data, error } = await supabase.rpc("complete_address_invite", {
    invite_token: token,
    address,
  });
  if (error) return "retry";
  if (!data) return "unavailable";
  reloadAddressInvite(token);
}

function reloadAddressInvite(token: string): never {
  const path = invitePath("address", token);
  revalidatePath(path);
  redirect(path);
}

export async function joinProject(token: string): Promise<string> {
  if (!INVITE_TOKEN.test(token)) return "This invitation is unavailable.";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_team_invite", {
    invite_token: token,
  });
  if (error?.code === "42501") return "Sign in to accept this invitation.";
  if (error) return "The address book couldn’t be joined. Try again.";
  if (!data) return "This invitation cannot be accepted with this account.";
  redirect(projectPath(data));
}
