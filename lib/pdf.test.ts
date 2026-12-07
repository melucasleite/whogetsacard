import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { PdfWriter } from "./pdf";

const latin1 = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");

/** A page with a dark band across the top third, to tell top from bottom. */
function band(width: number, height: number) {
  const gray = new Uint8Array(width * height).fill(255);
  gray.fill(0, 0, width * Math.floor(height / 3));
  return { width, height, gray };
}

async function build(pages: number) {
  const pdf = new PdfWriter("Envelopes (2026)");
  for (let i = 0; i < pages; i++) {
    await pdf.addPage({ width: 7.25, height: 5.25, image: band(30, 21) });
  }
  return new Uint8Array(await pdf.finish().arrayBuffer());
}

describe("PdfWriter", () => {
  it("writes one page per image at the size given, in points", async () => {
    const text = latin1(await build(3));
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("/Type /Pages /Count 3 ");
    expect(text.match(/\/Type \/Page /g)).toHaveLength(3);
    expect(text).toContain("/MediaBox [0 0 522 378]");
    expect(text).toContain("q 522 0 0 378 0 0 cm /Im Do Q");
    // Brackets in a title would end the string early.
    expect(text).toContain("/Title (Envelopes 2026)");
  });

  it("points the cross-reference table at the start of every object", async () => {
    const bytes = await build(2);
    const text = latin1(bytes);
    const start = Number(/startxref\n(\d+)\n%%EOF/.exec(text)?.[1]);
    expect(text.slice(start, start + 5)).toBe("xref\n");
    const rows = text
      .slice(start)
      .split("\n")
      .filter((row) => row.endsWith(" n "));
    // Catalog, page tree, three objects a page, and the document information.
    expect(rows).toHaveLength(2 + 2 * 3 + 1);
    rows.forEach((row, i) => {
      const offset = Number(row.slice(0, 10));
      expect(text.slice(offset, offset + `${i + 1} 0 obj`.length)).toBe(
        `${i + 1} 0 obj`,
      );
    });
  });

  it("stores the pixels so that inflating them gives the image back", async () => {
    const bytes = await build(1);
    const text = latin1(bytes);
    const length = Number(/\/FlateDecode \/Length (\d+)/.exec(text)?.[1]);
    const from = text.indexOf("stream\n") + "stream\n".length;
    const pixels = inflateSync(bytes.subarray(from, from + length));
    expect([...pixels]).toEqual([...band(30, 21).gray]);
  });

  it("refuses an image whose pixels do not match its size", async () => {
    const pdf = new PdfWriter();
    await expect(
      pdf.addPage({
        width: 1,
        height: 1,
        image: { width: 4, height: 4, gray: new Uint8Array(15) },
      }),
    ).rejects.toThrow();
  });
});
