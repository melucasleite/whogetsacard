import { describe, expect, it } from "vitest";
import {
  formatAddress,
  formatEnvelope,
  formatOneLine,
  normalizePostal,
  type Address,
} from "./format";
import { formSpec, matchRegion } from "./rules";

const blank: Address = {
  name: "",
  country: "US",
  line1: "",
  line2: "",
  neighborhood: "",
  city: "",
  region: "",
  postal_code: "",
};

describe("formatAddress", () => {
  it("writes a US address the USPS way", () => {
    const a: Address = {
      ...blank,
      name: "The Cohen Family",
      line1: "284 Prospect Park West",
      line2: "Apt 4B",
      city: "Brooklyn",
      region: "NY",
      postal_code: "11215",
    };
    expect(formatAddress(a, "US")).toEqual([
      "The Cohen Family",
      "284 Prospect Park West",
      "Apt 4B",
      "Brooklyn, NY 11215",
    ]);
  });

  it("writes a Brazilian address the Correios way and names the country from abroad", () => {
    const a: Address = {
      ...blank,
      name: "Ana e João Souza",
      country: "BR",
      line1: "Rua Harmonia, 445",
      line2: "Apto 82",
      neighborhood: "Vila Madalena",
      city: "São Paulo",
      region: "SP",
      postal_code: "05435000",
    };
    expect(formatAddress(a, "US")).toEqual([
      "Ana e João Souza",
      "Rua Harmonia, 445",
      "Apto 82 - Vila Madalena",
      "05435-000 São Paulo - SP",
      "BRAZIL",
    ]);
    expect(formatAddress(a, "BR").at(-1)).toBe("05435-000 São Paulo - SP");
  });

  it("copes with a Brazilian address that has no complement or no bairro", () => {
    const a: Address = {
      ...blank,
      country: "BR",
      name: "Bia",
      line1: "Rua A, 1",
      city: "Recife",
      region: "PE",
      postal_code: "50000-000",
    };
    expect(formatAddress({ ...a, neighborhood: "Boa Viagem" })).toEqual([
      "Bia",
      "Rua A, 1",
      "Boa Viagem",
      "50000-000 Recife - PE",
    ]);
    expect(formatAddress({ ...a, line2: "Casa 2" })).toEqual([
      "Bia",
      "Rua A, 1",
      "Casa 2",
      "50000-000 Recife - PE",
    ]);
  });

  it("writes a Spanish address with the province only when it differs from the city", () => {
    const madrid: Address = {
      ...blank,
      country: "ES",
      name: "Lucía Fernández",
      line1: "Calle de Fuencarral, 78",
      line2: "3º B",
      city: "Madrid",
      region: "M",
      postal_code: "28004",
    };
    expect(formatAddress(madrid, "US")).toEqual([
      "Lucía Fernández",
      "Calle de Fuencarral, 78",
      "3º B",
      "28004 Madrid",
      "SPAIN",
    ]);
    expect(
      formatAddress({
        ...madrid,
        city: "Vic",
        region: "B",
        postal_code: "08500",
      }),
    ).toContain("08500 Vic (Barcelona)");
  });

  it("writes a Japanese address in romaji from small to large", () => {
    const a: Address = {
      ...blank,
      country: "JP",
      name: "Haruka Tanaka",
      line1: "4-12-10 Jingumae",
      line2: "Maison Aoyama 302",
      city: "Shibuya-ku",
      region: "東京都",
      postal_code: "1500001",
    };
    expect(formatAddress(a, "US")).toEqual([
      "Haruka Tanaka",
      "4-12-10 Jingumae",
      "Maison Aoyama 302",
      "Shibuya-ku, Tokyo 150-0001",
      "JAPAN",
    ]);
  });

  it("writes a Japanese address in Japanese from large to small, name last", () => {
    const a: Address = {
      ...blank,
      country: "JP",
      name: "田中 遥",
      line1: "神宮前4-12-10",
      line2: "メゾン青山302",
      city: "渋谷区",
      region: "東京都",
      postal_code: "150-0001",
    };
    const lines = formatEnvelope(a, "US");
    expect(lines.map((l) => l.text)).toEqual([
      "〒150-0001",
      "東京都渋谷区神宮前4-12-10",
      "メゾン青山302",
      "田中 遥 様",
      "JAPAN",
    ]);
    expect(lines.find((l) => l.kind === "name")?.text).toBe("田中 遥 様");
  });

  it("follows the dataset for countries without a hand-tuned rule", () => {
    expect(
      formatAddress(
        {
          ...blank,
          country: "GB",
          name: "Ruth Abrams",
          line1: "14 Parkhill Road",
          city: "London",
          postal_code: "nw34yn",
        },
        "US",
      ),
    ).toEqual([
      "Ruth Abrams",
      "14 Parkhill Road",
      "LONDON",
      "NW3 4YN",
      "UNITED KINGDOM",
    ]);
    expect(
      formatAddress({
        ...blank,
        country: "DE",
        name: "Jonas Weiß",
        line1: "Kastanienallee 12",
        city: "Berlin",
        postal_code: "10435",
      }),
    ).toEqual(["Jonas Weiß", "Kastanienallee 12", "10435 Berlin"]);
    expect(
      formatAddress({
        ...blank,
        country: "IL",
        name: "Noa Levi",
        line1: "Dizengoff 99",
        city: "Tel Aviv",
        postal_code: "6439601",
      }),
    ).toEqual(["Noa Levi", "Dizengoff 99", "Tel Aviv 6439601"]);
  });

  it("drops the punctuation of a missing field", () => {
    expect(
      formatAddress({
        ...blank,
        name: "Sam",
        line1: "1 Main St",
        city: "Austin",
        postal_code: "78701",
      }),
    ).toEqual(["Sam", "1 Main St", "Austin 78701"]);
  });

  it("makes a one-line summary without the name", () => {
    expect(
      formatOneLine({
        ...blank,
        name: "Sam",
        line1: "1 Main St",
        city: "Austin",
        region: "TX",
        postal_code: "78701",
      }),
    ).toBe("1 Main St, Austin, TX 78701");
  });
});

describe("normalizePostal", () => {
  it("shapes codes by country", () => {
    expect(normalizePostal("BR", "01310200")).toBe("01310-200");
    expect(normalizePostal("US", "941101234")).toBe("94110-1234");
    expect(normalizePostal("JP", "１５００００１")).toBe("150-0001");
    expect(normalizePostal("CA", "m5v2t6")).toBe("M5V 2T6");
    expect(normalizePostal("DE", " 10435 ")).toBe("10435");
  });
});

describe("rules", () => {
  it("knows which fields a country uses", () => {
    expect(formSpec("BR").district?.label).toBe("Neighborhood");
    expect(formSpec("US").postal?.label).toBe("ZIP code");
    expect(formSpec("US").region?.options?.length).toBeGreaterThan(50);
    expect(formSpec("JP").city?.label).toBe("City / ward");
    expect(formSpec("DE").region).toBeUndefined();
  });

  it("maps region names from geocoders to keys", () => {
    expect(matchRegion("BR", "São Paulo")).toBe("SP");
    expect(matchRegion("US", "california")).toBe("CA");
    expect(matchRegion("JP", "Tokyo")).toBe("東京都");
    expect(matchRegion("DE", "Bayern")).toBe("Bayern");
  });
});
