/** Inches, as the envelope is addressed: the width is the long side. */
export type EnvelopeSize = { width: number; height: number };

const MM = 25.4;

/** The A7 envelope a 5 x 7 card goes in. */
export const DEFAULT_SIZE: EnvelopeSize = { width: 7.25, height: 5.25 };

/** The limits the database enforces too. */
export const MIN_SIDE = 3;
export const MAX_SIDE = 15;

export const ENVELOPE_SIZES: (EnvelopeSize & {
  id: string;
  name: string;
  /** The size the way the box of envelopes states it: short side first. */
  note: string;
})[] = [
  { id: "a7", name: "A7", note: "5¼ × 7¼ in", width: 7.25, height: 5.25 },
  { id: "a6", name: "A6", note: "4¾ × 6½ in", width: 6.5, height: 4.75 },
  { id: "a2", name: "A2", note: "4⅜ × 5¾ in", width: 5.75, height: 4.375 },
  { id: "a9", name: "A9", note: "5¾ × 8¾ in", width: 8.75, height: 5.75 },
  { id: "no10", name: "#10", note: "4⅛ × 9½ in", width: 9.5, height: 4.125 },
  {
    id: "c6",
    name: "C6",
    note: "114 × 162 mm",
    width: 162 / MM,
    height: 114 / MM,
  },
  {
    id: "dl",
    name: "DL",
    note: "110 × 220 mm",
    width: 220 / MM,
    height: 110 / MM,
  },
  {
    id: "c5",
    name: "C5",
    note: "162 × 229 mm",
    width: 229 / MM,
    height: 162 / MM,
  },
];

export const CARD_SIZES: typeof ENVELOPE_SIZES = [
  { id: "5x7", name: "", note: "5 × 7 in", width: 7, height: 5 },
  { id: "4x6", name: "", note: "4 × 6 in", width: 6, height: 4 },
  { id: "a2", name: "A2", note: "4¼ × 5½ in", width: 5.5, height: 4.25 },
  {
    id: "a6",
    name: "A6",
    note: "105 × 148 mm",
    width: 148 / MM,
    height: 105 / MM,
  },
];

const near = (a: number, b: number) => Math.abs(a - b) < 0.004;

/** The preset with these measurements, if there is one. */
export function presetFor(size: EnvelopeSize, sizes = ENVELOPE_SIZES) {
  return sizes.find(
    (preset) =>
      near(preset.width, size.width) && near(preset.height, size.height),
  );
}

/** A side from a form or the database, kept inside the limits. */
export function cleanSide(value: unknown, fallback: number): number {
  const side = Number(value);
  if (!Number.isFinite(side) || side <= 0) return fallback;
  return Math.round(Math.min(MAX_SIDE, Math.max(MIN_SIDE, side)) * 1000) / 1000;
}

const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)));

/** "5.25 × 7.25 in" or "114 × 162 mm", short side first like the presets. */
export function sizeText(size: EnvelopeSize, unit: "in" | "mm" = "in"): string {
  const sides = [size.height, size.width].map((side) =>
    unit === "mm" ? trim(side * MM, 0) : trim(side, 2),
  );
  return `${sides.join(" × ")} ${unit}`;
}

/** What to look for in the printer's paper size list. */
export function sizeLabel(size: EnvelopeSize): string {
  const preset = presetFor(size);
  return preset ? `${preset.note} (${preset.name} envelope)` : sizeText(size);
}

/**
 * How much the lettering grows or shrinks with the envelope: it follows the
 * tighter side, and stays within a range that is still easy to read.
 */
export function letteringScale(size: EnvelopeSize): number {
  const scale = Math.min(
    size.width / DEFAULT_SIZE.width,
    size.height / DEFAULT_SIZE.height,
  );
  return Math.round(Math.min(1.2, Math.max(0.8, scale)) * 100) / 100;
}

export const toInches = (value: number, unit: "in" | "mm") =>
  unit === "mm" ? value / MM : value;

export const fromInches = (value: number, unit: "in" | "mm") =>
  unit === "mm" ? Number((value * MM).toFixed(0)) : Number(value.toFixed(3));
