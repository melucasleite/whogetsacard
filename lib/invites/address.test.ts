import { describe, expect, it } from "vitest";
import { senderName } from "./address";
import { INVITE_LANGUAGES, inviteCopy } from "./locales";

describe("senderName", () => {
  it("is the first line of the return address", () => {
    expect(
      senderName("The Rosen Family\n12 Maple Street\nBrooklyn, NY 11215"),
    ).toBe("The Rosen Family");
    expect(senderName("  Ana e João \r\nRua Harmonia, 445")).toBe("Ana e João");
    expect(senderName("")).toBe("");
  });

  it("stops at the length the database takes", () => {
    expect(senderName("x".repeat(200))).toHaveLength(80);
  });
});

describe("the request page in every language", () => {
  it("has a place for the year in its title, and From and To labels", () => {
    expect(INVITE_LANGUAGES).toHaveLength(21);
    for (const [locale] of INVITE_LANGUAGES) {
      const copy = inviteCopy(locale);
      expect(copy.card, locale).toContain("{year}");
      expect(copy.from, locale).not.toBe("");
      expect(copy.to, locale).not.toBe("");
      expect(copy.from, locale).not.toBe(copy.to);
    }
  });
});
