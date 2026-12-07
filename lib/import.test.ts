import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";
import readExcelFile from "read-excel-file/node";
import { describe, expect, it } from "vitest";
import {
  TEMPLATE_COLUMNS,
  hasHeader,
  parseSheet,
  personKey,
  resolveCountry,
} from "./import";

const HEADER = TEMPLATE_COLUMNS.map((column) => column.header);

describe("resolveCountry", () => {
  it("takes codes, English names, local names and what people type", () => {
    expect(resolveCountry("BR")).toBe("BR");
    expect(resolveCountry("br")).toBe("BR");
    expect(resolveCountry("Brazil")).toBe("BR");
    expect(resolveCountry("Brasil")).toBe("BR");
    expect(resolveCountry("USA")).toBe("US");
    expect(resolveCountry("United States")).toBe("US");
    expect(resolveCountry("Estados Unidos")).toBe("US");
    expect(resolveCountry("España")).toBe("ES");
    expect(resolveCountry("日本")).toBe("JP");
    expect(resolveCountry("UK")).toBe("GB");
    expect(resolveCountry("Narnia")).toBeNull();
  });
});

describe("parseSheet", () => {
  it("reads the template's columns", () => {
    const { people, problems } = parseSheet(
      [
        HEADER,
        [
          "Ana e João Souza",
          "Brasil",
          "Rua Harmonia, 445",
          "Apto 82",
          "Vila Madalena",
          "São Paulo",
          "São Paulo",
          "05435000",
          "Friends, Family",
        ],
      ],
      "US",
    );
    expect(problems).toEqual([]);
    expect(people).toEqual([
      {
        row: 2,
        name: "Ana e João Souza",
        country: "BR",
        line1: "Rua Harmonia, 445",
        line2: "Apto 82",
        neighborhood: "Vila Madalena",
        city: "São Paulo",
        region: "SP",
        postal_code: "05435-000",
        groups: ["Friends", "Family"],
      },
    ]);
  });

  it("gives a row with no country the default one", () => {
    const { people } = parseSheet(
      [HEADER, ["The Cohen Family", "", "284 Prospect Park West"]],
      "US",
    );
    expect(people[0].country).toBe("US");
  });

  it("puts back the zeros Excel drops from a postal code", () => {
    const { people } = parseSheet(
      [
        ["Name", "Country", "ZIP"],
        ["Ada", "US", 2139],
        ["Bia", "BR", 1310200],
        ["Cy", "US", 11215],
      ],
      "US",
    );
    expect(people.map((p) => p.postal_code)).toEqual([
      "02139",
      "01310-200",
      "11215",
    ]);
  });

  it("understands other people's headers, in any order", () => {
    const { people } = parseSheet(
      [
        ["My holiday list"],
        [],
        ["CEP", "Cidade", "Nome", "Endereço", "UF", "País"],
        [
          "01310-200",
          "São Paulo",
          "Bia Lima",
          "Av. Paulista, 1000",
          "SP",
          "BR",
        ],
      ],
      "US",
    );
    expect(people).toHaveLength(1);
    expect(people[0]).toMatchObject({
      row: 4,
      name: "Bia Lima",
      country: "BR",
      line1: "Av. Paulista, 1000",
      city: "São Paulo",
      region: "SP",
      postal_code: "01310-200",
    });
  });

  it("joins first and last name columns", () => {
    const { people } = parseSheet(
      [
        ["First name", "Last name", "City"],
        ["Ruth", "Cohen", "Brooklyn"],
      ],
      "US",
    );
    expect(people[0].name).toBe("Ruth Cohen");
  });

  it("reports rows it has to leave out and skips empty ones", () => {
    const { people, problems, repeats } = parseSheet(
      [
        HEADER,
        ["Ruth Cohen", "US", "1 Main St"],
        [],
        ["", "US", "2 Main St"],
        ["Ed Park", "Narnia", "3 Main St"],
        ["ruth cohen", "United States", "1 main st"],
      ],
      "US",
    );
    expect(people.map((p) => p.name)).toEqual(["Ruth Cohen"]);
    expect(problems.map((p) => p.row)).toEqual([4, 5]);
    expect(problems[0].message).toBe("No name.");
    expect(problems[1].message).toContain("Narnia");
    expect(repeats).toBe(1);
  });

  it("says so when no row names the columns", () => {
    expect(
      parseSheet(
        [
          ["a", "b"],
          ["c", "d"],
        ],
        "US",
      ).foundHeader,
    ).toBe(false);
  });
});

describe("personKey", () => {
  it("ignores case, accents and the spacing of a postal code", () => {
    const a = { name: "João", country: "GB", line1: "1 High St" };
    expect(personKey({ ...a, postal_code: "SW1A 1AA" })).toBe(
      personKey({
        ...a,
        name: "joao",
        line1: "1 HIGH ST",
        postal_code: "sw1a1aa",
      }),
    );
  });
});

describe("the downloadable template", () => {
  it("has the importer's columns on its first sheet and nobody in it", async () => {
    const file = await readFile(
      new URL("../public/whogetsacard-template.xlsx", import.meta.url),
    );
    const sheets = await readExcelFile(file);
    expect(sheets.map((s) => s.sheet)).toEqual(["People", "How to fill it in"]);
    expect(sheets[0].data[0]).toEqual(HEADER);
    expect(hasHeader(sheets[0].data)).toBe(true);
    expect(parseSheet(sheets[0].data, "US").people).toEqual([]);
  });

  // Excel refuses a sheet whose parts are out of the order the file format
  // sets, even when every other reader shrugs. This is that order.
  it("has its sheets laid out in the order Excel insists on", async () => {
    const ORDER = [
      "sheetPr",
      "dimension",
      "sheetViews",
      "sheetFormatPr",
      "cols",
      "sheetData",
    ];
    const files = unzipSync(
      await readFile(
        new URL("../public/whogetsacard-template.xlsx", import.meta.url),
      ),
    );
    const sheets = Object.keys(files).filter((name) =>
      /^xl\/worksheets\/sheet\d+\.xml$/.test(name),
    );
    expect(sheets).toHaveLength(2);
    for (const name of sheets) {
      const xml = strFromU8(files[name]);
      const found = ORDER.filter((tag) => xml.includes(`<${tag}`));
      const inFile = [...found].sort(
        (a, b) => xml.indexOf(`<${a}`) - xml.indexOf(`<${b}`),
      );
      expect(inFile, name).toEqual(found);
    }
  });

  it("has examples that import cleanly", async () => {
    const file = await readFile(
      new URL("../public/whogetsacard-template.xlsx", import.meta.url),
    );
    const [, help] = await readExcelFile(file);
    const at = help.data.findIndex((row) => row[0] === "Examples");
    const { people, problems } = parseSheet(help.data.slice(at + 1), "US");
    expect(problems).toEqual([]);
    expect(people.map((p) => [p.country, p.region])).toEqual([
      ["US", "NY"],
      ["BR", "SP"],
      ["ES", "M"],
      ["JP", "京都府"],
    ]);
  });
});
