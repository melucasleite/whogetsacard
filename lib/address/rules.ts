import raw from "./rules.json";

/** [key, local name, latin name]. Empty strings when they equal the key. */
export type Sub = [key: string, name: string, latin: string];

export type Rule = {
  /** English country name. */
  name: string;
  /** libaddressinput format: %N name, %A street lines, %D district, %C city, %S region, %Z postal code, %n newline. */
  fmt?: string;
  /** Format to use when the address is written in Latin script (Japan, China, Korea, ...). */
  lfmt?: string;
  require?: string;
  upper?: string;
  zip?: string;
  zipex?: string;
  stateLabel?: string;
  cityLabel?: string;
  districtLabel?: string;
  zipLabel?: string;
  subs?: Sub[];
  /** Print the region's name instead of its key. */
  printSubName?: boolean;
};

const DEFAULT_FMT = "%N%n%O%n%A%n%C";

/**
 * Hand-tuned rules for the countries this app cares most about. They follow
 * the national post office rather than the generic dataset:
 *
 * - US: USPS line order, city in normal case (the dataset shouts it).
 * - BR: Correios puts the complement next to the bairro and the CEP in front
 *   of the city: "01310-200 São Paulo - SP".
 * - ES: Correos style "28200 San Lorenzo de El Escorial (Madrid)".
 * - JP: Japan Post order in Japanese (large to small, name last) and the
 *   reverse in romaji. Both use the city / ward field, which the dataset
 *   leaves out.
 *
 * %1 and %2 are the two street lines separately; %A is both.
 */
const OVERRIDES: Record<string, Partial<Rule>> = {
  US: { upper: "S" },
  BR: { fmt: "%N%n%1%n%2 - %D%n%Z %C - %S", upper: "S", zipLabel: "cep" },
  ES: { fmt: "%N%n%A%n%Z %C (%S)", upper: "", printSubName: true },
  JP: {
    fmt: "〒%Z%n%S%C%1%n%2%n%N",
    lfmt: "%N%n%1%n%2%n%C, %S %Z",
    upper: "",
    cityLabel: "city_ward",
  },
};

const base = raw as unknown as Record<string, Rule>;

const rules: Record<string, Rule> = Object.fromEntries(
  Object.entries(base).map(([code, rule]) => [
    code,
    { ...rule, fmt: rule.fmt ?? DEFAULT_FMT, ...OVERRIDES[code] },
  ]),
);

export function ruleFor(country: string): Rule {
  return rules[country] ?? { name: country, fmt: DEFAULT_FMT };
}

export function countryName(country: string): string {
  return rules[country]?.name ?? country;
}

/** Every country as [code, English name], sorted by name. */
export const COUNTRIES: [code: string, name: string][] = Object.entries(rules)
  .map(([code, rule]): [string, string] => [code, rule.name])
  .sort((a, b) => a[1].localeCompare(b[1], "en"));

const LABELS: Record<string, string> = {
  state: "State",
  province: "Province",
  prefecture: "Prefecture",
  county: "County",
  department: "Department",
  district: "District",
  do_si: "Do / Si",
  emirate: "Emirate",
  island: "Island",
  oblast: "Oblast",
  parish: "Parish",
  area: "Area",
  city: "City",
  city_ward: "City / ward",
  post_town: "Post town",
  suburb: "Suburb",
  neighborhood: "Neighborhood",
  townland: "Townland",
  village_township: "Village / township",
  zip: "ZIP code",
  cep: "CEP",
  postal: "Postal code",
  pin: "PIN code",
  eircode: "Eircode",
};

export type FieldSpec = {
  label: string;
  required: boolean;
};

export type FormSpec = {
  district?: FieldSpec;
  city?: FieldSpec;
  region?: FieldSpec & { options?: { value: string; label: string }[] };
  postal?: FieldSpec & { example?: string; pattern?: RegExp };
};

/** Which address fields a country uses, how to label them and which it needs. */
export function formSpec(country: string): FormSpec {
  const rule = ruleFor(country);
  const used = `${rule.fmt ?? ""}${rule.lfmt ?? ""}`;
  const needs = rule.require ?? "";
  const has = (token: string) => used.includes(`%${token}`);
  const spec: FormSpec = {};

  if (has("D")) {
    spec.district = {
      label: LABELS[rule.districtLabel ?? "suburb"],
      required: needs.includes("D"),
    };
  }
  if (has("C")) {
    spec.city = {
      label: LABELS[rule.cityLabel ?? "city"],
      required: needs.includes("C"),
    };
  }
  if (has("S")) {
    spec.region = {
      label: LABELS[rule.stateLabel ?? "province"],
      required: needs.includes("S"),
      options: rule.subs?.map(([key, name, latin]) => ({
        value: key,
        label: subLabel(key, name, latin),
      })),
    };
  }
  if (has("Z")) {
    spec.postal = {
      label: LABELS[rule.zipLabel ?? "postal"],
      required: needs.includes("Z"),
      example: rule.zipex,
      pattern: rule.zip ? new RegExp(`^(?:${rule.zip})$`, "i") : undefined,
    };
  }
  return spec;
}

function subLabel(key: string, name: string, latin: string): string {
  if (latin) return `${latin} (${key})`;
  if (name) return `${name} (${key})`;
  return key;
}

/** Lowercase, accents removed. Mirrors `public.fold` in the database. */
export function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/** Finds a region key from whatever a geocoder or a person typed. */
export function matchRegion(country: string, value: string): string {
  const subs = ruleFor(country).subs;
  const wanted = fold(value);
  if (!subs || !wanted) return value.trim();
  const hit = subs.find(
    ([key, name, latin]) =>
      fold(key) === wanted || fold(name) === wanted || fold(latin) === wanted,
  );
  return hit ? hit[0] : value.trim();
}
