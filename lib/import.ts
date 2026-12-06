// Turns the rows of a spreadsheet into people. The template's columns are the
// documented ones, but a spreadsheet somebody already keeps has its own
// headers ("Endereço", "ZIP", "State"), so each column answers to several.

import { normalizePostal, type Address } from "./address/format";
import { COUNTRIES, fold, matchRegion, ruleFor } from "./address/rules";

/** A person read from a spreadsheet. `row` is the row number as Excel shows it. */
export type ImportRow = Address & { groups: string[]; row: number };

export type ImportProblem = { row: number; message: string };

export type ParsedImport = {
  people: ImportRow[];
  /** Rows that are left out, and why. */
  problems: ImportProblem[];
  /** Rows that repeat an earlier row of the same file. */
  repeats: number;
  /** False when no row looks like column headers. */
  foundHeader: boolean;
};

type Field = keyof Address | "groups";

/** The template's columns, in order. */
export const TEMPLATE_COLUMNS: { field: Field; header: string }[] = [
  { field: "name", header: "Name" },
  { field: "country", header: "Country" },
  { field: "line1", header: "Address line 1" },
  { field: "line2", header: "Address line 2" },
  { field: "neighborhood", header: "Neighborhood" },
  { field: "city", header: "City" },
  { field: "region", header: "State / Province" },
  { field: "postal_code", header: "Postal code" },
  { field: "groups", header: "Groups" },
];

/** Contact exports split the name in two; the importer joins them again. */
type Column = Field | "first" | "last";

const HEADERS: Record<Column, string[]> = {
  first: ["first name", "given name", "primeiro nome"],
  last: ["last name", "surname", "family name", "sobrenome", "apellido"],
  name: [
    "name",
    "full name",
    "name on the envelope",
    "recipient",
    "nome",
    "nombre",
    "名前",
    "氏名",
  ],
  country: ["country", "country code", "pais", "国"],
  line1: [
    "address",
    "address line 1",
    "address 1",
    "line 1",
    "street",
    "street address",
    "street and number",
    "endereco",
    "logradouro",
    "rua",
    "direccion",
    "住所",
  ],
  line2: [
    "address line 2",
    "address 2",
    "line 2",
    "apartment",
    "apt",
    "unit",
    "suite",
    "complement",
    "complemento",
  ],
  neighborhood: [
    "neighborhood",
    "neighbourhood",
    "district",
    "suburb",
    "bairro",
    "colonia",
  ],
  city: ["city", "town", "city ward", "cidade", "ciudad", "municipio"],
  region: [
    "state",
    "province",
    "state province",
    "region",
    "prefecture",
    "county",
    "estado",
    "uf",
    "provincia",
  ],
  postal_code: [
    "postal code",
    "postcode",
    "post code",
    "zip",
    "zip code",
    "zipcode",
    "cep",
    "codigo postal",
    "郵便番号",
  ],
  groups: ["groups", "group", "tags", "labels", "grupos", "grupo"],
};

/** A header or a country name with case, accents and punctuation removed. */
const key = (value: string) =>
  fold(value)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const FIELD_BY_HEADER = new Map<string, Column>(
  (Object.entries(HEADERS) as [Column, string[]][]).flatMap(([field, names]) =>
    names.map((name): [string, Column] => [key(name), field]),
  ),
);

const cell = (value: unknown): string => {
  if (value == null || value instanceof Date) return "";
  return String(value).replace(/\s+/g, " ").trim();
};

/** Names people write that no list of official names has. */
const COUNTRY_ALIASES: Record<string, string> = {
  usa: "US",
  "u s a": "US",
  "u s": "US",
  america: "US",
  "united states of america": "US",
  eua: "US",
  "e u a": "US",
  uk: "GB",
  "u k": "GB",
  "great britain": "GB",
  britain: "GB",
  england: "GB",
  scotland: "GB",
  wales: "GB",
  "northern ireland": "GB",
  holland: "NL",
  korea: "KR",
  "czech republic": "CZ",
  turkey: "TR",
  uae: "AE",
  bra: "BR",
  esp: "ES",
  jpn: "JP",
  gbr: "GB",
  can: "CA",
  mex: "MX",
  deu: "DE",
  fra: "FR",
  ita: "IT",
  prt: "PT",
  arg: "AR",
  isr: "IL",
};

/** The languages a country name is recognized in. */
const NAME_LOCALES = ["en", "pt", "es", "fr", "de", "it", "ja"];

let countryIndex: Map<string, string> | undefined;

function countries(): Map<string, string> {
  if (countryIndex) return countryIndex;
  const index = new Map<string, string>();
  const add = (name: string | undefined, code: string) => {
    const k = name ? key(name) : "";
    if (k && !index.has(k)) index.set(k, code);
  };
  for (const [code, name] of COUNTRIES) add(name, code);
  for (const locale of NAME_LOCALES) {
    let names: Intl.DisplayNames;
    try {
      names = new Intl.DisplayNames([locale], { type: "region" });
    } catch {
      continue;
    }
    for (const [code] of COUNTRIES) {
      try {
        add(names.of(code), code);
      } catch {}
    }
  }
  for (const [alias, code] of Object.entries(COUNTRY_ALIASES)) {
    index.set(alias, code);
  }
  return (countryIndex = index);
}

const CODES = new Set(COUNTRIES.map(([code]) => code));

/** "Brasil", "brazil", "BR" and "United States" to their two-letter codes. */
export function resolveCountry(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  const upper = text.toUpperCase();
  if (CODES.has(upper)) return upper;
  return countries().get(key(text)) ?? null;
}

/**
 * Excel drops the zeros in front of a postal code it takes for a number:
 * 02139 turns into 2139. Put them back when that is what makes the code valid.
 */
function restoreZeros(country: string, postal: string): string {
  const pattern = ruleFor(country).zip;
  if (!pattern || !/^\d+$/.test(postal)) return postal;
  const valid = new RegExp(`^(?:${pattern})$`, "i");
  for (let zeros = 0; zeros <= 3; zeros++) {
    const padded = "0".repeat(zeros) + postal;
    if (valid.test(normalizePostal(country, padded))) return padded;
  }
  return postal;
}

/** The row that names the columns: it has a name column and one more we know. */
function findHeader(rows: unknown[][]): {
  at: number;
  columns: Map<Column, number>;
} | null {
  for (let at = 0; at < Math.min(rows.length, 15); at++) {
    const columns = new Map<Column, number>();
    (rows[at] ?? []).forEach((value, index) => {
      const field = FIELD_BY_HEADER.get(key(cell(value)));
      if (field && !columns.has(field)) columns.set(field, index);
    });
    const named = columns.has("name") || columns.has("first");
    if (named && columns.size >= 2) return { at, columns };
  }
  return null;
}

/** Whether a sheet has the column headers of an address list. */
export function hasHeader(rows: unknown[][]): boolean {
  return findHeader(rows) !== null;
}

/**
 * Reads one sheet. A row with no country takes `defaultCountry`. Rows without
 * a name, or with a country nobody can place, come back as problems.
 */
export function parseSheet(
  rows: unknown[][],
  defaultCountry: string,
): ParsedImport {
  const header = findHeader(rows);
  if (!header) {
    return { people: [], problems: [], repeats: 0, foundHeader: false };
  }

  const people: ImportRow[] = [];
  const problems: ImportProblem[] = [];
  const seen = new Set<string>();
  let repeats = 0;

  for (let i = header.at + 1; i < rows.length; i++) {
    const get = (field: Column) => {
      const index = header.columns.get(field);
      return index === undefined ? "" : cell(rows[i]?.[index]);
    };
    const row = i + 1;
    const name = (get("name") || `${get("first")} ${get("last")}`.trim()).slice(
      0,
      200,
    );
    const typedCountry = get("country");
    const rest = [
      get("line1"),
      get("line2"),
      get("neighborhood"),
      get("city"),
      get("region"),
      get("postal_code"),
    ];
    if (!name && !typedCountry && rest.every((value) => !value)) continue;
    if (!name) {
      problems.push({ row, message: "No name." });
      continue;
    }
    const country = typedCountry
      ? resolveCountry(typedCountry)
      : defaultCountry;
    if (!country) {
      problems.push({
        row,
        message: `"${typedCountry}" is not a country this knows. Use the English name or the two-letter code.`,
      });
      continue;
    }

    const person: ImportRow = {
      row,
      name,
      country,
      line1: rest[0].slice(0, 200),
      line2: rest[1].slice(0, 200),
      neighborhood: rest[2].slice(0, 120),
      city: rest[3].slice(0, 120),
      region: matchRegion(country, rest[4]).slice(0, 120),
      postal_code: normalizePostal(
        country,
        restoreZeros(country, rest[5]),
      ).slice(0, 20),
      groups: [
        ...new Set(
          get("groups")
            .split(/[,;]/)
            .map((group) => group.trim().slice(0, 40))
            .filter(Boolean),
        ),
      ].slice(0, 10),
    };

    const id = personKey(person);
    if (seen.has(id)) {
      repeats++;
      continue;
    }
    seen.add(id);
    people.push(person);
  }

  return { people, problems, repeats, foundHeader: true };
}

/** Two people with the same key are the same person at the same address. */
export function personKey(
  person: Pick<Address, "name" | "country" | "line1" | "postal_code">,
): string {
  return [
    fold(person.name),
    person.country,
    fold(person.line1),
    person.postal_code.replace(/\s+/g, "").toUpperCase(),
  ].join("|");
}
