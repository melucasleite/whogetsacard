// Address completion, called straight from the browser. Three free services,
// no API keys:
//
// - Photon (photon.komoot.io): worldwide street search on OpenStreetMap data.
// - ViaCEP (viacep.com.br): Brazilian CEP to street, bairro, city and state.
// - Zippopotam (zippopotam.us): postal code to city and state for ~60 countries.

import { normalizePostal, type Address } from "./format";
import { matchRegion, ruleFor } from "./rules";

export type AddressPatch = Partial<Omit<Address, "name">>;

export type Suggestion = {
  id: string;
  /** First line of the suggestion: the street address. */
  title: string;
  /** Second line: city, region, country. */
  subtitle: string;
  patch: AddressPatch;
};

/** Countries that write the house number before the street name. */
const NUMBER_FIRST = new Set(
  "US CA GB IE AU NZ FR LU MC SG IN ZA PH MY HK".split(" "),
);
/** Countries that put a comma between street and number. */
const COMMA_BEFORE_NUMBER = new Set("BR ES AR CO CL PE UY".split(" "));

function streetLine(country: string, street: string, number: string): string {
  if (!number) return street;
  if (!street) return number;
  if (NUMBER_FIRST.has(country)) return `${number} ${street}`;
  if (COMMA_BEFORE_NUMBER.has(country)) return `${street}, ${number}`;
  return `${street} ${number}`;
}

type PhotonProps = {
  osm_id?: number;
  osm_type?: string;
  name?: string;
  housenumber?: string;
  street?: string;
  locality?: string;
  district?: string;
  city?: string;
  county?: string;
  state?: string;
  country?: string;
  countrycode?: string;
  postcode?: string;
  type?: string;
};

function fromPhoton(p: PhotonProps): Suggestion | null {
  const country = p.countrycode?.toUpperCase();
  if (!country) return null;
  const street = p.street ?? (p.type === "street" ? p.name : "") ?? "";
  const line1 = streetLine(country, street, p.housenumber ?? "");
  if (!line1) return null;

  const fmt = `${ruleFor(country).fmt}${ruleFor(country).lfmt ?? ""}`;
  const city = p.city ?? p.county ?? "";
  const patch: AddressPatch = {
    country,
    line1,
    city,
    neighborhood: fmt.includes("%D") ? (p.district ?? p.locality ?? "") : "",
    region: fmt.includes("%S") && p.state ? matchRegion(country, p.state) : "",
    postal_code: p.postcode ? normalizePostal(country, p.postcode) : "",
  };
  return {
    id: `${p.osm_type}${p.osm_id}`,
    title: line1,
    subtitle: [p.district, city, p.state, p.country]
      .filter((part, i, all) => part && all.indexOf(part) === i)
      .join(", "),
    patch,
  };
}

/** Street search, worldwide. Returns up to six suggestions. */
export async function searchAddress(
  query: string,
  signal?: AbortSignal,
): Promise<Suggestion[]> {
  const q = query.trim();
  if (q.length < 4) return [];
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "8");
  url.searchParams.append("layer", "house");
  url.searchParams.append("layer", "street");
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error("Address search is not answering right now.");
  const data = (await res.json()) as {
    features?: { properties: PhotonProps }[];
  };
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  for (const feature of data.features ?? []) {
    const s = fromPhoton(feature.properties);
    if (!s) continue;
    const key = `${s.title}|${s.subtitle}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length === 6) break;
  }
  return out;
}

/**
 * City, region (and in Brazil street and bairro) for a postal code.
 * Returns null when the code is unknown or the country is not covered.
 */
export async function lookupPostalCode(
  country: string,
  code: string,
  signal?: AbortSignal,
): Promise<AddressPatch | null> {
  const postal = normalizePostal(country, code);
  const pattern = ruleFor(country).zip;
  if (
    !postal ||
    (pattern && !new RegExp(`^(?:${pattern})$`, "i").test(postal))
  ) {
    return null;
  }

  if (country === "BR") {
    const res = await fetch(
      `https://viacep.com.br/ws/${postal.replace(/\D/g, "")}/json/`,
      { signal },
    );
    if (!res.ok) return null;
    const d = (await res.json()) as {
      erro?: unknown;
      logradouro?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
    };
    if (d.erro) return null;
    return {
      line1: d.logradouro ?? "",
      neighborhood: d.bairro ?? "",
      city: d.localidade ?? "",
      region: d.uf ?? "",
      postal_code: postal,
    };
  }

  // Zippopotam romanizes Japanese place names oddly ("Toukyouto"), so skip it.
  if (country === "JP") return null;

  const key =
    country === "CA" || country === "GB" ? postal.split(" ")[0] : postal;
  const res = await fetch(
    `https://api.zippopotam.us/${country.toLowerCase()}/${encodeURIComponent(key)}`,
    { signal },
  );
  if (!res.ok) return null;
  const d = (await res.json()) as {
    places?: {
      "place name"?: string;
      state?: string;
      "state abbreviation"?: string;
    }[];
  };
  const place = d.places?.[0];
  if (!place) return null;
  const fmt = ruleFor(country).fmt ?? "";
  const abbr = place["state abbreviation"] ?? "";
  const hasKey = ruleFor(country).subs?.some(([k]) => k === abbr);
  return {
    // Several towns can share a code; only fill the city when there is one.
    city: d.places?.length === 1 ? (place["place name"] ?? "") : "",
    region: !fmt.includes("%S")
      ? ""
      : hasKey
        ? abbr
        : matchRegion(country, place.state ?? ""),
    postal_code: postal,
  };
}
