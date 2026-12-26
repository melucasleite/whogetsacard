import type { SupabaseClient } from "@supabase/supabase-js";
import type { Address } from "@/lib/address/format";
import type { Database } from "@/lib/db/types";
import { DEFAULT_SIZE } from "@/lib/envelopes";
import { UUID } from "@/lib/projects";

export const PAGE_SIZE = 25;

export const MESSAGE_MAX = 2000;
export const NOTES_MAX = 500;

/** sessionStorage key: the address book leaves the ids to print here. */
export const MESSAGE_PRINT_KEY = "whogetsacard:print-messages";
export const PRINT_KEY = "whogetsacard:print";

export type Person = Address & {
  id: string;
  groupIds: string[];
  /** A reminder for whoever sends the card. It never goes on the envelope. */
  notes: string;
  /** The envelope for the year on screen is printed. */
  printed: boolean;
  signed: boolean;
  signer: string;
  message: string;
  /** The card for the year on screen has gone out. */
  sent: boolean;
};

export type Group = { id: string; name: string; count: number };

export type Summary = {
  /** The year the numbers are for. */
  season: number;
  /** This year. */
  current: number;
  /** Every year that has at least one card or draft, newest first. */
  seasons: number[];
  people: number;
  messages: number;
  /** Envelopes printed and cards signed or sent, in that year. */
  printed: number;
  signed: number;
  signers: string[];
  sent: number;
  countries: { country: string; count: number }[];
  groups: Group[];
};

export const SORTS = {
  name: { label: "Name, A to Z", column: "name_key", ascending: true },
  "name-desc": { label: "Name, Z to A", column: "name_key", ascending: false },
  newest: { label: "Newest first", column: "created_at", ascending: false },
  oldest: { label: "Oldest first", column: "created_at", ascending: true },
  country: { label: "Country", column: "country", ascending: true },
  "country-desc": {
    label: "Country, reversed",
    column: "country",
    ascending: false,
  },
  city: { label: "City, A to Z", column: "city", ascending: true },
  "city-desc": { label: "City, Z to A", column: "city", ascending: false },
} as const;

export type SortKey = keyof typeof SORTS;

/**
 * How far a card has come: the envelope is printed, the card is signed, then
 * it is sent. All three steps are ticked separately, per person and year.
 */
export const CARD_FILTERS = {
  "to-print": "Not printed yet",
  printed: "Printed, not sent",
  signed: "Signed, not sent",
  "to-sign": "Not signed yet",
  "not-sent": "Not sent yet",
  sent: "Sent",
} as const;

export type CardFilter = "" | keyof typeof CARD_FILTERS;

/** What the list is narrowed to. Lives in the URL so a view can be bookmarked. */
export type Filters = {
  q: string;
  country: string;
  group: string;
  missingAddress: boolean;
  message: "" | "ready" | "missing";
  /** "to-print" leaves out a card that is already sent, printed or not. */
  card: CardFilter;
  sort: SortKey;
  page: number;
  /** The year whose cards are on screen. 0 means this year. */
  year: number;
};

/** Cards are counted per calendar year, the way `current_season()` does. */
export const thisYear = () => new Date().getUTCFullYear();

/** A year from the browser, or 0 when it is not one. */
export function parseYear(value: unknown): number {
  const year = Number(value);
  return Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : 0;
}

type RawParams = Record<string, string | string[] | undefined>;

export function parseFilters(params: RawParams): Filters {
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };
  const sort = one("sort");
  // Links from before envelopes were tracked say `sent=yes` or `sent=no`.
  const legacy = one("sent");
  const card =
    one("card") ||
    (legacy === "yes" ? "sent" : legacy === "no" ? "not-sent" : "");
  const country = one("country").toUpperCase();
  const message = one("message");
  const group = one("group");
  return {
    q: one("q").slice(0, 100),
    country: /^[A-Z]{2}$/.test(country) ? country : "",
    group: UUID.test(group) ? group : "",
    message: message === "ready" || message === "missing" ? message : "",
    missingAddress: one("address") === "missing",
    card: Object.hasOwn(CARD_FILTERS, card) ? (card as CardFilter) : "",
    sort: Object.hasOwn(SORTS, sort) ? (sort as SortKey) : "name",
    page: Math.max(1, Math.floor(Number(one("page"))) || 1),
    year: parseYear(one("year")),
  };
}

/** The query string for a set of filters, leaving out the defaults. */
export function filtersToQuery(filters: Filters, project?: string): string {
  const params = new URLSearchParams();
  if (project) params.set("project", project);
  if (filters.q) params.set("q", filters.q);
  if (filters.country) params.set("country", filters.country);
  if (filters.group) params.set("group", filters.group);
  if (filters.missingAddress) params.set("address", "missing");
  if (filters.message) params.set("message", filters.message);
  if (filters.card) params.set("card", filters.card);
  if (filters.sort !== "name") params.set("sort", filters.sort);
  if (filters.page > 1) params.set("page", String(filters.page));
  if (filters.year) params.set("year", String(filters.year));
  const query = params.toString();
  return query ? `?${query}` : "";
}

type Client = SupabaseClient<Database>;
type ListRow = Database["public"]["Views"]["people_list"]["Row"];

const COLUMNS =
  "id,name,country,line1,line2,neighborhood,city,region,postal_code,notes,group_ids,sent,sent_seasons,printed_seasons,signed_seasons,cards";

/** `season` picks the year for the card details and all three steps. Without it, this year. */
export function toPerson(row: Partial<ListRow>, season?: number): Person {
  const year = season || thisYear();
  const card = row.cards?.[year];
  return {
    signed: row.signed_seasons?.includes(year) ?? false,
    signer: card?.signer ?? "",
    message: card?.message ?? "",
    id: row.id ?? "",
    name: row.name ?? "",
    country: row.country ?? "US",
    line1: row.line1 ?? "",
    line2: row.line2 ?? "",
    neighborhood: row.neighborhood ?? "",
    city: row.city ?? "",
    region: row.region ?? "",
    postal_code: row.postal_code ?? "",
    groupIds: row.group_ids ?? [],
    notes: row.notes ?? "",
    printed: (row.printed_seasons ?? []).includes(year),
    sent: season
      ? (row.sent_seasons ?? []).includes(season)
      : (row.sent ?? false),
  };
}

/**
 * Search words, folded the way the `search` column is (lowercase, accents
 * removed). The database does the folding when the text is not plain ASCII so
 * both sides agree on letters like ß and ø.
 */
async function searchTerms(supabase: Client, q: string): Promise<string[]> {
  if (!q) return [];
  let folded = q.toLowerCase();
  if (/[^\x00-\x7f]/.test(q)) {
    const { data } = await supabase.rpc("fold", { value: q });
    if (data) folded = data;
  }
  return folded
    .replace(/[%_*\\,()]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
}

function filtered(
  supabase: Client,
  columns: string,
  project: string,
  f: Filters,
  terms: string[],
) {
  const season = f.year || thisYear();
  let query = supabase
    .from("people_list")
    .select(f.message ? columns + ",written:card_details()" : columns, {
      count: "exact",
    })
    .eq("user_id", project);
  for (const term of terms) query = query.ilike("search", `%${term}%`);
  if (f.country) query = query.eq("country", f.country);
  if (f.group) query = query.contains("group_ids", [f.group]);
  if (f.missingAddress)
    query = query.filter("line1", "match", "^[[:space:]]*$");
  const year = `{${season}}`;
  // A left join keeps people without any card row in the missing group.
  if (f.message) {
    query = query
      .eq("written.season", season)
      .filter("written.message", "match", "[^[:space:]]");
    query =
      f.message === "ready"
        ? query.not("written", "is", null)
        : query.is("written", null);
  }
  if (f.card === "sent") query = query.contains("sent_seasons", [season]);
  if (f.card === "signed") query = query.contains("signed_seasons", [season]);
  if (f.card === "to-sign") query = query.not("signed_seasons", "cs", year);
  if (f.card === "printed") query = query.contains("printed_seasons", [season]);
  if (f.card === "to-print") query = query.not("printed_seasons", "cs", year);
  if (f.card && f.card !== "sent")
    query = query.not("sent_seasons", "cs", year);
  const sort = SORTS[f.sort];
  query = query.order(sort.column, { ascending: sort.ascending });
  if (sort.column !== "name_key") query = query.order("name_key");
  return query.order("id");
}

export async function listPeople(
  supabase: Client,
  project: string,
  filters: Filters,
): Promise<{ people: Person[]; total: number; page: number }> {
  const terms = await searchTerms(supabase, filters.q);
  const fetchPage = (page: number) =>
    filtered(supabase, COLUMNS, project, filters, terms)
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
      .overrideTypes<Partial<ListRow>[]>();

  let page = filters.page;
  let { data, count, error } = await fetchPage(page);
  // A page past the end (a stale link, or the last row of a page deleted):
  // PostgREST answers 416 for it, so ask for the count and show the last page.
  if (error || (data?.length === 0 && page > 1)) {
    const head = await filtered(supabase, "id", project, filters, terms).range(
      0,
      0,
    );
    if (head.error) throw new Error(head.error.message);
    page = Math.max(1, Math.ceil((head.count ?? 0) / PAGE_SIZE));
    ({ data, count, error } = await fetchPage(page));
  }
  if (error) throw new Error(error.message);
  const season = filters.year || thisYear();
  return {
    people: (data ?? []).map((row) => toPerson(row, season)),
    total: count ?? 0,
    page,
  };
}

/** Every id that matches the filters, across all pages. */
export async function listIds(
  supabase: Client,
  project: string,
  filters: Filters,
): Promise<string[]> {
  const terms = await searchTerms(supabase, filters.q);
  const ids: string[] = [];
  const CHUNK = 1000;
  for (let from = 0; ; from += CHUNK) {
    const { data, error } = await filtered(
      supabase,
      "id",
      project,
      filters,
      terms,
    )
      .range(from, from + CHUNK - 1)
      .overrideTypes<{ id: string }[]>();
    if (error) throw new Error(error.message);
    ids.push(...(data ?? []).map((row) => row.id));
    if (!data || data.length < CHUNK) return ids;
  }
}

/** The home screen numbers for one year. 0 means this year. */
export async function getSummary(
  supabase: Client,
  project: string,
  year = 0,
): Promise<Summary> {
  const [summary, written] = await Promise.all([
    supabase.rpc("project_summary", {
      project,
      ...(year ? { for_season: year } : {}),
    }),
    supabase
      .from("card_details")
      .select("person_id", { count: "exact", head: true })
      .eq("user_id", project)
      .eq("season", year || thisYear())
      .filter("message", "match", "[^[:space:]]"),
  ]);
  if (summary.error) throw new Error(summary.error.message);
  if (written.error) throw new Error(written.error.message);
  return {
    ...(summary.data as unknown as Summary),
    messages: written.count ?? 0,
  };
}

export type Settings = {
  from_country: string;
  return_address: string;
  envelope_style: "classic" | "script" | "modern";
  /** Inches. The width is the long side. */
  envelope_width: number;
  envelope_height: number;
};

export const DEFAULT_SETTINGS: Settings = {
  from_country: "US",
  return_address: "",
  envelope_style: "classic",
  envelope_width: DEFAULT_SIZE.width,
  envelope_height: DEFAULT_SIZE.height,
};

export async function getSettings(
  supabase: Client,
  project: string,
): Promise<Settings> {
  const { data } = await supabase
    .from("settings")
    .select(
      "from_country,return_address,envelope_style,envelope_width,envelope_height",
    )
    .eq("user_id", project)
    .maybeSingle();
  return data ? (data as Settings) : DEFAULT_SETTINGS;
}
