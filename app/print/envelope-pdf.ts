import type { EnvelopeSize } from "@/lib/envelopes";
import { PdfWriter } from "@/lib/pdf";

/**
 * Envelopes or cards as a PDF, one to a page, each page the size of the envelope.
 *
 * The lettering is drawn again on a canvas, line by line, where the browser
 * laid it out on the page: the same fonts, sizes and positions as the
 * envelopes on screen, at print resolution. The page is a picture of the
 * lettering, in black and white, with nothing behind it.
 *
 * The envelopes passed in must be laid out at full size, without `zoom`.
 */

/** Print resolution, and the most pixels a canvas is sure to hold. */
const DPI = 600;
const MAX_PIXELS = 16_000_000;
const CSS_PX_PER_INCH = 96;

const LETTERING =
  ".envelope-return, .envelope-name, .envelope-line, .message-body";

type Glyph = { text: string; left: number; right: number; top: number };

/**
 * The characters of a text node, grouped into the lines the browser broke
 * them into. A character that takes no room (a line break, a space folded
 * away at the end of a line) is left out.
 */
function linesOf(node: Text, range: Range): Glyph[][] {
  const lines: Glyph[][] = [];
  let line: Glyph[] | undefined;
  for (let i = 0; i < node.data.length;) {
    const text = String.fromCodePoint(node.data.codePointAt(i)!);
    range.setStart(node, i);
    range.setEnd(node, i + text.length);
    i += text.length;
    const rect = [...range.getClientRects()].find((r) => r.width > 0);
    if (!rect) continue;
    const { left, right, top, height } = rect;
    if (!line || Math.abs(top - line[0].top) > height / 2) {
      line = [];
      lines.push(line);
    }
    line.push({ text, left, right, top });
  }
  return lines
    .map((glyphs) => {
      let end = glyphs.length;
      while (end > 0 && !glyphs[end - 1].text.trim()) end--;
      return glyphs.slice(0, end);
    })
    .filter((glyphs) => glyphs.length > 0);
}

const transforms: Record<string, (text: string) => string> = {
  uppercase: (text) => text.toUpperCase(),
  lowercase: (text) => text.toLowerCase(),
};

/** Draws the lettering of one envelope. The context is in CSS pixels. */
function drawEnvelope(
  envelope: HTMLElement,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
) {
  const origin = envelope.getBoundingClientRect();
  const range = document.createRange();
  for (const element of envelope.querySelectorAll<HTMLElement>(LETTERING)) {
    const style = getComputedStyle(element);
    // A canvas has no way to ask for lining figures, but its text starts from
    // the canvas element's own font settings, so they go there.
    canvas.style.fontVariantNumeric = style.fontVariantNumeric;
    canvas.style.fontFeatureSettings = style.fontFeatureSettings;
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ctx.fillStyle = style.color;
    ctx.textBaseline = "alphabetic";
    const spacing = parseFloat(style.letterSpacing) || 0;
    const canSpace = "letterSpacing" in ctx;
    const transform = transforms[style.textTransform] ?? ((text) => text);

    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      for (const glyphs of linesOf(walker.currentNode as Text, range)) {
        const text = transform(glyphs.map((glyph) => glyph.text).join(""));
        if (canSpace) ctx.letterSpacing = `${spacing}px`;
        const measured = ctx.measureText(text);
        // The top of a letter's box is one ascent above the baseline. Take it
        // from a Latin letter when there is one: Japanese and Chinese come
        // from another font, whose box sits differently.
        const anchor =
          glyphs.find((glyph) => glyph.text.codePointAt(0)! < 0x2e80) ??
          glyphs[0];
        const baseline =
          anchor.top + measured.fontBoundingBoxAscent - origin.top;
        const left = glyphs[0].left - origin.left;
        const width = glyphs[glyphs.length - 1].right - glyphs[0].left;

        const fits =
          Math.abs(measured.width - width) <= Math.max(1, width * 0.01);
        if (fits && (canSpace || spacing === 0)) {
          ctx.fillText(text, left, baseline);
        } else {
          // The canvas would set this line differently from the page (a font
          // feature it does not know, say), so place every letter where the
          // page has it.
          if (canSpace) ctx.letterSpacing = "0px";
          for (const glyph of glyphs) {
            ctx.fillText(
              transform(glyph.text),
              glyph.left - origin.left,
              baseline,
            );
          }
        }
      }
    }
  }
}

/** What is on the canvas, on white paper, as one grey byte a pixel. */
function toGray(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const { data } = ctx.getImageData(0, 0, width, height);
  const gray = new Uint8Array(width * height).fill(255);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    const alpha = data[p + 3];
    if (alpha === 0) continue;
    const ink = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    gray[i] = Math.round(255 - (alpha * (255 - ink)) / 255);
  }
  return gray;
}

export async function sheetsToPdf(
  envelopes: HTMLElement[],
  size: EnvelopeSize,
  options: {
    title?: string;
    /** Called as each envelope is finished, with how many are done. */
    onProgress?: (done: number) => void;
    /** Dots per inch. Left out, it is print resolution. */
    dpi?: number;
  } = {},
): Promise<Blob> {
  await document.fonts.ready;

  const area = size.width * size.height;
  const dpi = Math.min(options.dpi ?? DPI, Math.sqrt(MAX_PIXELS / area));
  const width = Math.round(size.width * dpi);
  const height = Math.round(size.height * dpi);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  // It has to be in the page for its font settings to count.
  canvas.style.cssText =
    "position:fixed;left:0;top:0;width:1px;height:1px;visibility:hidden;pointer-events:none";
  document.body.append(canvas);
  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("This browser cannot make a PDF. Use Print.");

    const pdf = new PdfWriter(options.title);
    for (const [i, envelope] of envelopes.entries()) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.scale(dpi / CSS_PX_PER_INCH, dpi / CSS_PX_PER_INCH);
      drawEnvelope(envelope, canvas, ctx);
      await pdf.addPage({
        width: size.width,
        height: size.height,
        image: { width, height, gray: toGray(ctx, width, height) },
      });
      options.onProgress?.(i + 1);
    }
    return pdf.finish();
  } finally {
    canvas.remove();
  }
}
