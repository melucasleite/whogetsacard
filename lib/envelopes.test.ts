import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIZE,
  ENVELOPE_SIZES,
  cleanSide,
  letteringScale,
  presetFor,
  sizeLabel,
} from "./envelopes";

describe("envelope sizes", () => {
  it("starts on the A7 envelope", () => {
    expect(ENVELOPE_SIZES[0]).toMatchObject({ id: "a7", ...DEFAULT_SIZE });
    expect(sizeLabel(DEFAULT_SIZE)).toBe("5¼ × 7¼ in (A7 envelope)");
  });

  it("finds a metric preset after the database rounds it", () => {
    // 220 x 110 mm, stored as numeric(6, 3) inches.
    expect(presetFor({ width: 8.661, height: 4.331 })?.id).toBe("dl");
  });

  it("describes a custom size short side first", () => {
    expect(sizeLabel({ width: 6, height: 4 })).toBe("4 × 6 in");
  });

  it("keeps every preset landscape and inside the limits", () => {
    for (const size of ENVELOPE_SIZES) {
      expect(size.width).toBeGreaterThan(size.height);
      expect(cleanSide(size.width, 0)).toBeCloseTo(size.width, 3);
      expect(cleanSide(size.height, 0)).toBeCloseTo(size.height, 3);
    }
  });

  it("clamps a side and falls back on nonsense", () => {
    expect(cleanSide(40, 7.25)).toBe(15);
    expect(cleanSide(1, 7.25)).toBe(3);
    expect(cleanSide("abc", 7.25)).toBe(7.25);
  });

  it("scales the lettering with the tighter side, within reason", () => {
    expect(letteringScale(DEFAULT_SIZE)).toBe(1);
    expect(letteringScale({ width: 9.5, height: 4.125 })).toBe(0.8);
    expect(letteringScale({ width: 15, height: 15 })).toBe(1.2);
  });
});
