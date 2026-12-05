import { fold, ruleFor, type Rule } from "./rules";

export type Address = {
  name: string;
  /** ISO 3166-1 alpha-2, uppercase. */
  country: string;
  line1: string;
  line2: string;
  /** Bairro, colonia, suburb: the part of town below the city. */
  neighborhood: string;
  city: string;
  /** State, province or prefecture. A region key when the country has a list. */
  region: string;
  postal_code: string;
};

export type EnvelopeLine = {
  text: string;
  kind: "name" | "address" | "country";
};

const NON_LATIN = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;

/** True when the address is written in a script other than Latin. */
export function isLocalScript(a: Address): boolean {
  return NON_LATIN.test(`${a.name}${a.line1}${a.line2}${a.city}`);
}

const JP_HONORIFIC = /(様|殿|御中|先生|さん|行|宛)$/;

/**
 * The lines to write on an envelope, in the destination country's own format.
 * When the card crosses a border (`from` differs from the destination) the
 * country goes on the last line in capitals, as the Universal Postal Union asks.
 */
export function formatEnvelope(a: Address, from?: string): EnvelopeLine[] {
  const rule = ruleFor(a.country);
  const local = isLocalScript(a);
  const fmt = (!local && rule.lfmt) || rule.fmt || "";
  const upper = rule.upper ?? "";
  const up = (token: string, value: string) =>
    upper.includes(token) ? value.toLocaleUpperCase() : value;

  const street = [a.line1, a.line2].map((l) => l.trim()).filter(Boolean);
  let name = a.name.trim();
  if (a.country === "JP" && local && name && !JP_HONORIFIC.test(name)) {
    name = `${name} 様`;
  }
  let region = regionText(rule, a.region.trim(), local);
  // Spain: a province that repeats the city adds nothing ("Madrid (Madrid)").
  if (a.country === "ES" && fold(region) === fold(a.city)) region = "";

  const values: Record<string, string[]> = {
    N: [name],
    O: [],
    X: [],
    A: street,
    "1": street.slice(0, 1),
    "2": street.slice(1, 2),
    D: [a.neighborhood.trim()],
    C: [up("C", a.city.trim())],
    S: [up("S", region)],
    Z: [up("Z", normalizePostal(a.country, a.postal_code))],
  };

  const lines: EnvelopeLine[] = [];
  for (const template of fmt.split("%n")) {
    for (const text of fillLine(template, values)) {
      lines.push({
        text,
        kind: template.includes("%N") && text === name ? "name" : "address",
      });
    }
  }
  if (from && from !== a.country) {
    lines.push({ text: rule.name.toLocaleUpperCase("en"), kind: "country" });
  }
  return lines;
}

/** The envelope lines as plain text, one per row. */
export function formatAddress(a: Address, from?: string): string[] {
  return formatEnvelope(a, from).map((line) => line.text);
}

/** The address without the name on one line, for lists. */
export function formatOneLine(a: Address): string {
  return formatEnvelope({ ...a, name: "" })
    .map((line) => line.text)
    .join(", ");
}

/**
 * Fills one template line. A missing field takes the punctuation in front of
 * it along, so "%C, %S %Z" without a state reads "Austin 78701" and not
 * "Austin,  78701". A multi-line value (two street lines) yields two lines.
 */
function fillLine(
  template: string,
  values: Record<string, string[]>,
): string[] {
  const parts = template.split(/(%[A-Z0-9])/).filter(Boolean);
  const fields = parts.filter((p) => p.startsWith("%"));
  if (fields.length === 0) return [];

  if (fields.length === 1) {
    const at = parts.indexOf(fields[0]);
    const before = parts.slice(0, at).join("");
    const after = parts.slice(at + 1).join("");
    return (values[fields[0][1]] ?? [])
      .filter(Boolean)
      .map((value) => `${before}${value}${after}`);
  }

  let out = "";
  let wrote = false;
  let pending = "";
  let fieldIndex = 0;
  for (const part of parts) {
    if (!part.startsWith("%")) {
      pending += part;
      continue;
    }
    const value = (values[part[1]] ?? []).filter(Boolean).join(" ");
    const leading = fieldIndex === 0;
    fieldIndex++;
    if (value) {
      // Keep the separator between two present fields, and a true prefix
      // (the "〒" before a Japanese postal code).
      if (wrote || leading) out += pending;
      out += value;
      wrote = true;
    }
    pending = "";
  }
  // A closing literal belongs to the last field: ")" after "(%S".
  const lastField = fields[fields.length - 1];
  if (pending && (values[lastField[1]] ?? []).some(Boolean)) out += pending;
  out = out.replace(/\s+\($/, "").trim();
  return out ? [out] : [];
}

function regionText(rule: Rule, value: string, local: boolean): string {
  const sub = rule.subs?.find(([key]) => key === value);
  if (!sub) return value;
  const [key, name, latin] = sub;
  if (rule.printSubName) return name || key;
  if (!local && latin) return latin;
  return key;
}

const POSTAL_SHAPES: Record<string, (digits: string, raw: string) => string> = {
  BR: (d, raw) => (d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : raw),
  US: (d, raw) => (d.length === 9 ? `${d.slice(0, 5)}-${d.slice(5)}` : raw),
  JP: (d, raw) => (d.length === 7 ? `${d.slice(0, 3)}-${d.slice(3)}` : raw),
  PT: (d, raw) => (d.length === 7 ? `${d.slice(0, 4)}-${d.slice(4)}` : raw),
  PL: (d, raw) => (d.length === 5 ? `${d.slice(0, 2)}-${d.slice(2)}` : raw),
  CA: (_, raw) => {
    const c = raw.replace(/\s+/g, "").toUpperCase();
    return c.length === 6
      ? `${c.slice(0, 3)} ${c.slice(3)}`
      : raw.toUpperCase();
  },
  GB: (_, raw) => {
    const c = raw.replace(/\s+/g, "").toUpperCase();
    return c.length >= 5 ? `${c.slice(0, -3)} ${c.slice(-3)}` : c;
  },
  NL: (_, raw) => {
    const c = raw.replace(/\s+/g, "").toUpperCase();
    return c.length === 6 ? `${c.slice(0, 4)} ${c.slice(4)}` : c;
  },
};

/** Puts a postal code in its country's usual shape: 01310200 becomes 01310-200. */
export function normalizePostal(country: string, value: string): string {
  const raw = value.trim().replace(/\s+/g, " ");
  // Japanese forms often arrive with full-width digits.
  const ascii = raw.replace(/[０-９]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  );
  const shape = POSTAL_SHAPES[country];
  return shape ? shape(ascii.replace(/\D/g, ""), ascii) : ascii;
}
