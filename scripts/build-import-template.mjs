// Writes the spreadsheet people download to fill in their address list:
// public/whogetsacard-template.xlsx. Run with `yarn import-template` after
// changing the columns here. lib/import.test.ts reads the file back, so a
// column the importer does not recognize fails the tests.

import writeExcelFile from "write-excel-file/node";

const OUT = new URL("../public/whogetsacard-template.xlsx", import.meta.url);

const COLUMNS = [
  {
    header: "Name",
    width: 28,
    note: "The name as it goes on the envelope. Every row needs one.",
  },
  {
    header: "Country",
    width: 16,
    note: "The name or the two-letter code: Brazil, Brasil and BR all work. Empty means the country you mail from.",
  },
  {
    header: "Address line 1",
    width: 30,
    note: "Street and number.",
  },
  {
    header: "Address line 2",
    width: 18,
    note: "Apartment, suite or complement. Optional.",
  },
  {
    header: "Neighborhood",
    width: 18,
    note: "Bairro, colonia or suburb, for countries that write one. Optional.",
  },
  { header: "City", width: 20, note: "City or town." },
  {
    header: "State / Province",
    width: 16,
    note: "The abbreviation or the full name: SP, New York, 京都府.",
  },
  {
    header: "Postal code",
    width: 14,
    note: "ZIP code, CEP or postal code. With or without the dash.",
  },
  {
    header: "Groups",
    width: 20,
    note: "Optional. Separate several with commas. A group that does not exist yet is created.",
  },
];

// Made-up people, one per country the app tunes by hand.
const EXAMPLES = [
  [
    "The Cohen Family",
    "United States",
    "284 Prospect Park West",
    "Apt 4B",
    "",
    "Brooklyn",
    "NY",
    "11215",
    "Family",
  ],
  [
    "Ana e João Souza",
    "Brazil",
    "Rua Harmonia, 445",
    "Apto 82",
    "Vila Madalena",
    "São Paulo",
    "SP",
    "05435-000",
    "Friends",
  ],
  [
    "Familia Aguirre",
    "Spain",
    "Calle Floridablanca, 5",
    "4º izq.",
    "",
    "San Lorenzo de El Escorial",
    "Madrid",
    "28200",
    "Friends, Work",
  ],
  [
    "佐藤 健一",
    "Japan",
    "中京区河原町通三条上る",
    "",
    "",
    "京都市",
    "京都府",
    "604-8004",
    "",
  ],
];

const bold = (value) => ({
  value,
  fontWeight: "bold",
  backgroundColor: "#E9EEFA",
});
const headers = COLUMNS.map((column) => bold(column.header));
const widths = COLUMNS.map((column) => ({ width: column.width }));

await writeExcelFile([
  {
    sheet: "People",
    data: [headers],
    columns: widths,
    // No frozen header row: write-excel-file 4.1.3 writes the freeze in the
    // wrong place in the sheet, and Excel then calls the file corrupted.
  },
  {
    sheet: "How to fill it in",
    data: [
      [bold("Column"), bold("What goes in it")],
      ...COLUMNS.map((column) => [column.header, column.note]),
      [],
      ["One person per row on the People sheet. Rows here are not imported."],
      [],
      [bold("Examples")],
      headers,
      ...EXAMPLES,
    ],
    columns: [{ width: 28 }, { width: 60 }, ...widths.slice(2)],
  },
]).toFile(OUT.pathname);

console.log(`Wrote ${OUT.pathname}`);
