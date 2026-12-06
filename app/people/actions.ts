"use server";

import { refresh } from "next/cache";
import { normalizePostal, type Address } from "@/lib/address/format";
import { COUNTRIES } from "@/lib/address/rules";
import { DEFAULT_SIZE, cleanSide } from "@/lib/envelopes";
import { personKey } from "@/lib/import";
import {
  getSettings,
  listIds,
  parseFilters,
  parseYear,
  toPerson,
  type Filters,
  type Person,
  type Settings,
} from "@/lib/people";
import { createClient } from "@/lib/supabase/server";

// Every action runs as the signed-in user: the Supabase client carries their
// token and row-level security does the authorization. The explicit session
// check only turns "zero rows" into a clearer message.

export type Result<T = null> =
  { ok: true; data: T } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COUNTRY_CODES = new Set(COUNTRIES.map(([code]) => code));
const SIGNED_OUT = "You are signed out. Sign in again to keep going.";

const fail = (error: string): Result<never> => ({ ok: false, error });
const done = <T>(data: T): Result<T> => ({ ok: true, data });

async function session() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, signedIn: Boolean(data?.claims?.sub) };
}

const text = (value: unknown, max: number) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

const uuids = (values: unknown): string[] =>
  Array.isArray(values)
    ? [...new Set(values.filter((v): v is string => UUID.test(String(v))))]
    : [];

/** The year argument for `mark_sent`. Empty lets the database use this year. */
const season = (year: unknown) => {
  const valid = parseYear(year);
  return valid ? { for_season: valid } : {};
};

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The id of the group with this name, creating it when it is new. */
async function ensureGroup(supabase: Supabase, name: string) {
  const escaped = name.replace(/[\\%_]/g, (ch) => `\\${ch}`);
  const existing = await supabase
    .from("groups")
    .select("id")
    .ilike("name", escaped)
    .maybeSingle();
  if (existing.data) return existing.data.id;
  const created = await supabase
    .from("groups")
    .insert({ name })
    .select("id")
    .single();
  return created.data?.id ?? null;
}

export type PersonInput = Address & {
  id?: string;
  groupIds: string[];
  /** Names of groups to create and put this person in. */
  newGroups: string[];
  sent: boolean;
  /** The year `sent` is about. Left out, it is this year. */
  year?: number;
};

export async function savePerson(input: PersonInput): Promise<Result<string>> {
  const { supabase, signedIn } = await session();
  if (!signedIn) return fail(SIGNED_OUT);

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
  };
  if (!row.name) return fail("Add the name that goes on the envelope.");
  if (!COUNTRY_CODES.has(country)) return fail("Pick a country.");

  let id = input.id;
  if (id) {
    if (!UUID.test(id)) return fail("That person no longer exists.");
    const { data, error } = await supabase
      .from("people")
      .update(row)
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) return fail(error.message);
    if (!data) return fail("That person no longer exists.");
  } else {
    const { data, error } = await supabase
      .from("people")
      .insert(row)
      .select("id")
      .single();
    if (error) return fail(error.message);
    id = data.id;
  }

  const groupIds = new Set(uuids(input.groupIds));
  for (const raw of (input.newGroups ?? []).slice(0, 10)) {
    const name = text(raw, 40);
    if (!name) continue;
    const groupId = await ensureGroup(supabase, name);
    if (groupId) groupIds.add(groupId);
  }
  const current = await supabase
    .from("person_groups")
    .select("group_id")
    .eq("person_id", id);
  const had = new Set((current.data ?? []).map((r) => r.group_id));
  const removed = [...had].filter((g) => !groupIds.has(g));
  const added = [...groupIds].filter((g) => !had.has(g));
  if (removed.length) {
    await supabase
      .from("person_groups")
      .delete()
      .eq("person_id", id)
      .in("group_id", removed);
  }
  if (added.length) {
    const { error } = await supabase
      .from("person_groups")
      .insert(added.map((group_id) => ({ person_id: id!, group_id })));
    if (error) return fail(error.message);
  }

  const { error } = await supabase.rpc("mark_sent", {
    ids: [id],
    sent: Boolean(input.sent),
    ...season(input.year),
  });
  if (error) return fail(error.message);

  refresh();
  return done(id);
}

export async function deletePeople(ids: string[]): Promise<Result> {
  const { supabase, signedIn } = await session();
  if (!signedIn) return fail(SIGNED_OUT);
  const { error } = await supabase.rpc("delete_people", { ids: uuids(ids) });
  if (error) return fail(error.message);
  refresh();
  return done(null);
}

/** Marks cards as sent, or not, for one year. Without a year, this year. */
export async function markSent(
  ids: string[],
  sent: boolean,
  year?: number,
): Promise<Result> {
  const { supabase, signedIn } = await session();
  if (!signedIn) return fail(SIGNED_OUT);
  const { error } = await supabase.rpc("mark_sent", {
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
): Promise<Result> {
  const { supabase, signedIn } = await session();
  if (!signedIn) return fail(SIGNED_OUT);
  let target: string | null = null;
  if ("id" in group) {
    target = UUID.test(group.id) ? group.id : null;
  } else {
    const name = text(group.name, 40);
    if (!name) return fail("Give the group a name.");
    target = await ensureGroup(supabase, name);
  }
  if (!target) return fail("That group no longer exists.");
  const { error } = await supabase.rpc("add_to_group", {
    ids: uuids(ids),
    target,
  });
  if (error) return fail(error.message);
  refresh();
  return done(null);
}

export async function renameGroup(id: string, name: string): Promise<Result> {
  const { supabase, signedIn } = await session();
  if (!signedIn) return fail(SIGNED_OUT);
  const clean = text(name, 40);
  if (!clean || !UUID.test(id)) return fail("Give the group a name.");
  const { error } = await supabase
    .from("groups")
    .update({ name: clean })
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

export async function deleteGroup(id: string): Promise<Result> {
  const { supabase, signedIn } = await session();
  if (!signedIn) return fail(SIGNED_OUT);
  if (!UUID.test(id)) return done(null);
  const { error } = await supabase.from("groups").delete().eq("id", id);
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
): Promise<Result<{ added: number; skipped: number }>> {
  const { supabase, signedIn } = await session();
  if (!signedIn) return fail(SIGNED_OUT);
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
  const links: { person_id: string; group_id: string }[] = [];
  for (const { person, groups } of fresh) {
    for (const name of groups) {
      const key = name.toLowerCase();
      if (!groupIds.has(key)) {
        groupIds.set(key, await ensureGroup(supabase, name));
      }
      const group_id = groupIds.get(key);
      if (group_id) links.push({ person_id: person.id, group_id });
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
): Promise<Result<string[]>> {
  const { supabase, signedIn } = await session();
  if (!signedIn) return fail(SIGNED_OUT);
  // The filters come from the browser, so parse them again.
  const safe = parseFilters({
    q: String(filters?.q ?? ""),
    country: String(filters?.country ?? ""),
    group: String(filters?.group ?? ""),
    sent: String(filters?.sent ?? ""),
    year: String(filters?.year ?? ""),
  });
  try {
    return done(await listIds(supabase, safe));
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Could not load.");
  }
}

/** The people to print, in name order, with the saved envelope settings. */
export async function peopleForPrint(
  ids: string[],
): Promise<Result<{ people: Person[]; settings: Settings }>> {
  const { supabase, signedIn } = await session();
  if (!signedIn) return fail(SIGNED_OUT);
  const [rows, settings] = await Promise.all([
    supabase.rpc("people_by_ids", { ids: uuids(ids) }),
    getSettings(supabase),
  ]);
  if (rows.error) return fail(rows.error.message);
  return done({ people: (rows.data ?? []).map(toPerson), settings });
}

export async function saveSettings(input: Settings): Promise<Result> {
  const { supabase, signedIn } = await session();
  if (!signedIn) return fail(SIGNED_OUT);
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
    from_country,
    envelope_style,
    return_address,
    envelope_width: cleanSide(input.envelope_width, DEFAULT_SIZE.width),
    envelope_height: cleanSide(input.envelope_height, DEFAULT_SIZE.height),
  });
  if (error) return fail(error.message);
  return done(null);
}
