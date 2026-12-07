/**
 * A PDF made of pictures: every page is one greyscale image that fills it.
 * It is all the envelope download needs, so there is no PDF library behind
 * it. The pages are compressed as they arrive and the file is put together at
 * the end, so a long run never holds more than one page of pixels.
 */

export type PdfPage = {
  /** The page, in inches. */
  width: number;
  height: number;
  /** One byte a pixel, rows from the top: 0 is black and 255 is white. */
  image: { width: number; height: number; gray: Uint8Array };
};

const POINTS_PER_INCH = 72;

/** A length in points, without a tail of float noise. */
const points = (inches: number) =>
  String(Number((inches * POINTS_PER_INCH).toFixed(3)));

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === "undefined") {
    throw new Error("This browser cannot make a PDF. Use Print instead.");
  }
  // "deflate" is the zlib format, which is what a PDF's FlateDecode reads.
  const stream = new Blob([bytes as Uint8Array<ArrayBuffer>])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Letters, digits and spaces only, so the title needs no escaping. */
const plain = (value: string) => value.replace(/[^A-Za-z0-9 .,-]/g, "").trim();

export class PdfWriter {
  private parts: Uint8Array[] = [];
  private length = 0;
  /** Where each object starts. Objects 1 and 2 are the catalog and the page tree. */
  private offsets = new Map<number, number>();
  private next = 3;
  private pages: number[] = [];

  constructor(private title = "") {
    // The second line is four bytes above 127, which marks the file as binary.
    this.bytes(new TextEncoder().encode("%PDF-1.4\n"));
    this.bytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  }

  private bytes(part: Uint8Array) {
    this.parts.push(part);
    this.length += part.length;
  }

  private text(value: string) {
    this.bytes(new TextEncoder().encode(value));
  }

  private object(id: number, dictionary: string, stream?: Uint8Array) {
    this.offsets.set(id, this.length);
    this.text(`${id} 0 obj\n${dictionary}\n`);
    if (stream) {
      this.text("stream\n");
      this.bytes(stream);
      this.text("\nendstream\n");
    }
    this.text("endobj\n");
  }

  async addPage({ width, height, image }: PdfPage) {
    if (image.gray.length !== image.width * image.height) {
      throw new Error("The page image is not the size it says it is.");
    }
    const [picture, contents, page] = [this.next, this.next + 1, this.next + 2];
    this.next += 3;

    const data = await deflate(image.gray);
    this.object(
      picture,
      `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${data.length} >>`,
      data,
    );
    // An image is one unit square: stretch it over the whole page.
    const draw = new TextEncoder().encode(
      `q ${points(width)} 0 0 ${points(height)} 0 0 cm /Im Do Q`,
    );
    this.object(contents, `<< /Length ${draw.length} >>`, draw);
    this.object(
      page,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${points(width)} ${points(height)}] /Resources << /XObject << /Im ${picture} 0 R >> >> /Contents ${contents} 0 R >>`,
    );
    this.pages.push(page);
  }

  /** The finished file. Nothing can be added after this. */
  finish(): Blob {
    const info = this.next;
    this.object(1, "<< /Type /Catalog /Pages 2 0 R >>");
    this.object(
      2,
      `<< /Type /Pages /Count ${this.pages.length} /Kids [${this.pages.map((id) => `${id} 0 R`).join(" ")}] >>`,
    );
    this.object(info, `<< /Title (${plain(this.title)}) >>`);

    const start = this.length;
    const count = info + 1;
    let table = `xref\n0 ${count}\n0000000000 65535 f \n`;
    for (let id = 1; id < count; id++) {
      table += `${String(this.offsets.get(id)).padStart(10, "0")} 00000 n \n`;
    }
    this.text(
      `${table}trailer\n<< /Size ${count} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${start}\n%%EOF\n`,
    );
    return new Blob(this.parts as Uint8Array<ArrayBuffer>[], {
      type: "application/pdf",
    });
  }
}
