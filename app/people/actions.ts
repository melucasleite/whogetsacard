"use server";

import { refresh } from "next/cache";
import { normalizePostal, type Address } from "@/lib/address/format";
import { COUNTRIES } from "@/lib/address/rules";
import { DEFAULT_SIZE, cleanSide } from "@/lib/envelopes";
import { personKey } from "@/lib/import";
import { type Recipient } from "@/lib/messages";
import {
  NOTES_MAX,
  MESSAGE_MAX,
  thisYear,
  getSettings,
  listIds,
  parseFilters,
  parseYear,
  toPerson,
  type Filters,
  type Person,
  type Settings,
} from "@/lib/people";
import { UUID } from "@/lib/projects";
import { createClient } from "@/lib/supabase/server";

// Every action runs as the signed-in user: the Supabase client carries their
// token and row-level security does the authorization. The explicit session
// check only turns "zero rows" into a clearer message.

export type Result<T = null> =
  { ok: true; data: T } | { ok: false; error: string };

const COUNTRY_CODES = new Set(COUNTRIES.map(([code]) => code));

const fail = (error: string): Result<never> => ({ ok: false, error });
const done = <T>(data: T): Result<T> => ({ ok: true, data });

async function session(requested?: string) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub;
  if (!user)
    return { error: "You are signed out. Sign in again to keep going." };

  const project = requested ?? user;
  if (project === user) return { supabase, project };
  if (typeof project === "string" && UUID.test(project)) {
    const access = await supabase.rpc("can_access_project", { project });
    if (access.data) return { supabase, project };
  }
  return { error: "You do not have access to that address book." };
}

const text = (value: unknown, max: number) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** Free text that keeps its line breaks, without blank lines piling up. */
const multiline = (value: unknown, max: number) =>
  String(value ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);

const uuids = (values: unknown): string[] =>
  Array.isArray(values)
    ? [...new Set(values.filter((v): v is string => UUID.test(String(v))))]
    : [];

/** The year argument for marking cards. Empty lets the database use this year. */
const season = (year: unknown) => {
  const valid = parseYear(year);
  return valid ? { for_season: valid } : {};
};

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The id of the group with this name, creating it when it is new. */
async function ensureGroup(supabase: Supabase, project: string, name: string) {
  const escaped = name.replace(/[\\%_]/g, (ch) => `\\${ch}`);
  const existing = await supabase
    .from("groups")
    .select("id")
    .eq("user_id", project)
    .ilike("name", escaped)
    .maybeSingle();
  if (existing.data) return existing.data.id;
  const created = await supabase
    .from("groups")
    .insert({ name, user_id: project })
    .select("id")
    .single();
  return created.data?.id ?? null;
}

export type PersonInput = Address & {
  id?: string;
  groupIds: string[];
  notes: string;
  /** Names of groups to create and put this person in. */
  newGroups: string[];
  printed: boolean;
  signed: boolean;
  signer: string;
  message: string;
  sent: boolean;
  /** The year `printed` and `sent` are about. Left out, it is this year. */
  year?: number;
};

export async function savePerson(
  input: PersonInput,
  requested?: string,
): Promise<Result<string>> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  const { supabase, project } = access;

  const country = text(input.country, 2).toUpperCase();
  const row = {
    name: text(input.name, 200),
    country,
    line1: text(input.line1, 200),
    line2: text(input.line2, 200),
    neighborhood: text(input.neighborhood, 120),
    city: text(input.city, 120),
    region: text(input.region, 120),
    postal_code: normalizePostal(country, text(input.postal_code, 20)),
    notes: multiline(input.notes, NOTES_MAX),
  };
  if (!row.name) return fail("Add the name that goes on the envelope.");
  if (!COUNTRY_CODES.has(country)) return fail("Pick a country.");

  let id = input.id;
  if (id) {
    if (!UUID.test(id)) return fail("That person no longer exists.");
    const { data, error } = await supabase
      .from("people")
      .update(row)
      .eq("user_id", project)
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) return fail(error.message);
    if (!data) return fail("That person no longer exists.");
  } else {
    const { data, error } = await supabase
      .from("people")
      .insert({ ...row, user_id: project })
      .select("id")
      .single();
    if (error) return fail(error.message);
    id = data.id;
  }

  const groupIds = new Set(uuids(input.groupIds));
  for (const raw of (input.newGroups ?? []).slice(0, 10)) {
    const name = text(raw, 40);
    if (!name) continue;
    const groupId = await ensureGroup(supabase, project, name);
    if (groupId) groupIds.add(groupId);
  }
  const current = await supabase
    .from("person_groups")
    .select("group_id")
    .eq("user_id", project)
    .eq("person_id", id);
  const had = new Set((current.data ?? []).map((r) => r.group_id));
  const removed = [...had].filter((g) => !groupIds.has(g));
  const added = [...groupIds].filter((g) => !had.has(g));
  if (removed.length) {
    await supabase
      .from("person_groups")
      .delete()
      .eq("user_id", project)
      .eq("person_id", id)
      .in("group_id", removed);
  }
  if (added.length) {
    const { error } = await supabase.from("person_groups").insert(
      added.map((group_id) => ({
        person_id: id!,
        group_id,
        user_id: project,
      })),
    );
    if (error) return fail(error.message);
  }

  const { error } = await supabase.rpc("project_save_card", {
    project,
    recipient: id,
    for_season: parseYear(input.year) || thisYear(),
    signer_name: text(input.signer, 60),
    body: String(input.message ?? "")
      .trim()
      .slice(0, MESSAGE_MAX),
    is_printed: Boolean(input.printed),
    is_signed: Boolean(input.signed),
    is_sent: Boolean(input.sent),
  });
  if (error) return fail(error.message);

  refresh();
  return done(id);
}

export async function deletePeople(
  ids: string[],
  requested?: string,
): Promise<Result> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  const { supabase, project } = access;
  const { error } = await supabase.rpc("project_delete_people", {
    project,
    ids: uuids(ids),
  });
  if (error) return fail(error.message);
  refresh();
  return done(null);
}

/** Marks envelopes as printed, or not, for one year. Without a year, this year. */
export async function markPrinted(
  ids: string[],
  printed: boolean,
  year?: number,
  requested?: string,
): Promise<Result> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  const { supabase, project } = access;
  const { error } = await supabase.rpc("project_mark_printed", {
    project,
    ids: uuids(ids),
    printed: Boolean(printed),
    ...season(year),
  });
  if (error) return fail(error.message);
  refresh();
  return done(null);
}

export async function markSigned(
  ids: string[],
  signed: boolean,
  year?: number,
  requested?: string,
): Promise<Result> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  const { supabase, project } = access;
  const { error } = await supabase.rpc("project_mark_signed", {
    project,
    ids: uuids(ids),
    signed: Boolean(signed),
    ...season(year),
  });
  if (error) return fail(error.message);
  refresh();
  return done(null);
}

/** Marks cards as sent, or not, for one year. Without a year, this year. */
export async function markSent(
  ids: string[],
  sent: boolean,
  year?: number,
  requested?: string,
): Promise<Result> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  const { supabase, project } = access;
  const { error } = await supabase.rpc("project_mark_sent", {
    project,
    ids: uuids(ids),
    sent: Boolean(sent),
    ...season(year),
  });
  if (error) return fail(error.message);
  refresh();
  return done(null);
}

/** Adds people to a group. `group` is a group id, or a name for a new group. */
export async function addToGroup(
  ids: string[],
  group: { id: string } | { name: string },
  requested?: string,
): Promise<Result> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  const { supabase, project } = access;
  let target: string | null = null;
  if ("id" in group) {
    target = UUID.test(group.id) ? group.id : null;
  } else {
    const name = text(group.name, 40);
    if (!name) return fail("Give the group a name.");
    target = await ensureGroup(supabase, project, name);
  }
  if (!target) return fail("That group no longer exists.");
  const { error } = await supabase.rpc("project_add_to_group", {
    project,
    ids: uuids(ids),
    target,
  });
  if (error) return fail(error.message);
  refresh();
  return done(null);
}

export async function renameGroup(
  id: string,
  name: string,
  requested?: string,
): Promise<Result> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  const { supabase, project } = access;
  const clean = text(name, 40);
  if (!clean || !UUID.test(id)) return fail("Give the group a name.");
  const { error } = await supabase
    .from("groups")
    .update({ name: clean })
    .eq("user_id", project)
    .eq("id", id);
  if (error) {
    return fail(
      error.code === "23505"
        ? "You already have a group with that name."
        : error.message,
    );
  }
  refresh();
  return done(null);
}

export async function deleteGroup(
  id: string,
  requested?: string,
): Promise<Result> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  const { supabase, project } = access;
  if (!UUID.test(id)) return done(null);
  const { error } = await supabase
    .from("groups")
    .delete()
    .eq("user_id", project)
    .eq("id", id);
  if (error) return fail(error.message);
  refresh();
  return done(null);
}

export type ImportInput = Address & { groups: string[] };

/** How many people one `importPeople` call takes. The dialog sends batches. */
const IMPORT_BATCH = 500;

/**
 * Adds people read from a spreadsheet. Someone already in the address book
 * with the same name, country, street and postal code is skipped, so the same
 * file can be imported twice.
 */
export async function importPeople(
  input: ImportInput[],
  requested?: string,
): Promise<Result<{ added: number; skipped: number }>> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  const { supabase, project } = access;
  if (!Array.isArray(input) || input.length > IMPORT_BATCH) {
    return fail("That is too many people for one batch.");
  }

  // The rows come from the browser, so clean them the way savePerson does.
  const rows = input.flatMap((raw) => {
    const country = text(raw?.country, 2).toUpperCase();
    const name = text(raw?.name, 200);
    if (!name || !COUNTRY_CODES.has(country)) return [];
    const groups = Array.isArray(raw.groups) ? raw.groups : [];
    return [
      {
        person: {
          id: crypto.randomUUID(),
          user_id: project,
          name,
          country,
          line1: text(raw.line1, 200),
          line2: text(raw.line2, 200),
          neighborhood: text(raw.neighborhood, 120),
          city: text(raw.city, 120),
          region: text(raw.region, 120),
          postal_code: normalizePostal(country, text(raw.postal_code, 20)),
        },
        groups: groups
          .slice(0, 10)
          .map((group) => text(group, 40))
          .filter(Boolean),
      },
    ];
  });

  const have = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("people")
      .select("name,country,line1,postal_code")
      .eq("user_id", project)
      .order("id")
      .range(from, from + 999);
    if (error) return fail(error.message);
    for (const person of data) have.add(personKey(person));
    if (data.length < 1000) break;
  }
  const fresh = rows.filter(({ person }) => {
    const key = personKey(person);
    return have.has(key) ? false : Boolean(have.add(key));
  });
  const skipped = input.length - fresh.length;
  if (fresh.length === 0) return done({ added: 0, skipped });

  const { error } = await supabase
    .from("people")
    .insert(fresh.map(({ person }) => person));
  if (error) return fail(error.message);

  const groupIds = new Map<string, string | null>();
  const links: { person_id: string; group_id: string; user_id: string }[] = [];
  for (const { person, groups } of fresh) {
    for (const name of groups) {
      const key = name.toLowerCase();
      if (!groupIds.has(key)) {
        groupIds.set(key, await ensureGroup(supabase, project, name));
      }
      const group_id = groupIds.get(key);
      if (group_id)
        links.push({ person_id: person.id, group_id, user_id: project });
    }
  }
  if (links.length) {
    const linked = await supabase
      .from("person_groups")
      .upsert(links, { ignoreDuplicates: true });
    if (linked.error) {
      refresh();
      return fail(
        `The people were added, but not their groups: ${linked.error.message}`,
      );
    }
  }

  refresh();
  return done({ added: fresh.length, skipped });
}

/** Every id that matches the current filters, across all pages. */
export async function selectAllIds(
  filters: Filters,
  requested?: string,
): Promise<Result<string[]>> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  const { supabase, project } = access;
  // The filters come from the browser, so parse them again.
  const safe = parseFilters({
    q: String(filters?.q ?? ""),
    country: String(filters?.country ?? ""),
    group: String(filters?.group ?? ""),
    address: filters?.missingAddress === true ? "missing" : "",
    message: String(filters?.message ?? ""),
    sort: String(filters?.sort ?? ""),
    card: String(filters?.card ?? ""),
    year: String(filters?.year ?? ""),
  });
  try {
    return done(await listIds(supabase, project, safe));
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Could not load.");
  }
}

/** In envelope order, with the message for just the requested year. */
export async function messageRecipients(
  ids: string[],
  year: number,
  requested?: string,
): Promise<Result<Recipient[]>> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  if (!parseYear(year)) return fail("Choose a valid card year.");
  const { supabase, project } = access;
  const selected = uuids(ids);
  const people: Recipient[] = [];
  // PostgREST limits a response to 1,000 rows.
  for (let start = 0; start < selected.length; start += 1000) {
    const { data, error } = await supabase
      .rpc("project_people_by_ids", { project, ids: selected })
      .select("id,name,cards")
      .range(start, start + 999);
    if (error) return fail(error.message);
    for (const row of data) {
      const { id, name, message, signer } = toPerson(row, year);
      people.push({ id, name, body: message || null, signer });
    }
    if (data.length < 1000) break;
  }
  return done(people);
}

export async function saveMessage(
  id: string,
  year: number,
  message: string | null,
  requested?: string,
): Promise<Result<string | null>> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  if (!UUID.test(id) || !parseYear(year))
    return fail("Choose a recipient and year.");
  const { supabase, project } = access;
  const key = { user_id: project, person_id: id, season: year };
  // Only an explicit removal deletes a saved message.
  const body =
    typeof message === "string" ? message.replace(/\r\n?/g, "\n").trim() : null;
  if (message !== null && (!body || body.length > MESSAGE_MAX))
    return fail(`Write a message of up to ${MESSAGE_MAX} characters.`);
  // Only touch the message. An editor may have just changed the signer or signed status.
  const { error } = await supabase
    .from("card_details")
    .upsert(
      { ...key, message: body ?? "" },
      { onConflict: "person_id,season" },
    );
  if (error)
    return fail(
      "Couldn’t save this message. Check that the person is still in this address book and try again.",
    );
  refresh();
  return done(body);
}

/** The people to print, in name order, with the saved envelope settings. */
export async function peopleForPrint(
  ids: string[],
  requested?: string,
  year?: number,
): Promise<Result<{ people: Person[]; settings: Settings }>> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  const { supabase, project } = access;
  const [rows, settings] = await Promise.all([
    supabase.rpc("project_people_by_ids", { project, ids: uuids(ids) }),
    getSettings(supabase, project),
  ]);
  if (rows.error) return fail(rows.error.message);
  return done({
    people: (rows.data ?? []).map((row) =>
      toPerson(row, parseYear(year) || thisYear()),
    ),
    settings,
  });
}

export async function saveSettings(
  input: Settings,
  requested?: string,
): Promise<Result> {
  const access = await session(requested);
  if (access.error !== undefined) return fail(access.error);
  const { supabase, project } = access;
  const from_country = text(input.from_country, 2).toUpperCase();
  const envelope_style = input.envelope_style;
  if (!COUNTRY_CODES.has(from_country)) return fail("Pick a country.");
  if (!["classic", "script", "modern"].includes(envelope_style)) {
    return fail("Pick an envelope style.");
  }
  const return_address = String(input.return_address ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 5)
    .join("\n")
    .slice(0, 400);
  const { error } = await supabase.from("settings").upsert({
    user_id: project,
    from_country,
    envelope_style,
    return_address,
    envelope_width: cleanSide(input.envelope_width, DEFAULT_SIZE.width),
    envelope_height: cleanSide(input.envelope_height, DEFAULT_SIZE.height),
  });
  if (error) return fail(error.message);
  return done(null);
}
