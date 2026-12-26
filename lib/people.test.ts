import { describe, expect, it } from "vitest";
import { filtersToQuery, parseFilters, thisYear, toPerson } from "./people";

describe("the card filter", () => {
  it("reads each step of a card from the link", () => {
    expect(parseFilters({ card: "to-print" }).card).toBe("to-print");
    expect(parseFilters({ card: "printed" }).card).toBe("printed");
    expect(parseFilters({ card: "not-sent" }).card).toBe("not-sent");
    expect(parseFilters({ card: "sent" }).card).toBe("sent");
  });

  it("ignores a step it does not know", () => {
    expect(parseFilters({ card: "unknown" }).card).toBe("");
    expect(parseFilters({ card: "constructor" }).card).toBe("");
    expect(parseFilters({}).card).toBe("");
  });

  it("still opens links from before envelopes were tracked", () => {
    expect(parseFilters({ sent: "yes" }).card).toBe("sent");
    expect(parseFilters({ sent: "no" }).card).toBe("not-sent");
    expect(parseFilters({ sent: "maybe" }).card).toBe("");
    expect(parseFilters({ sent: "yes", card: "printed" }).card).toBe("printed");
  });

  it("goes back into the link, and is left out when it is not set", () => {
    const filters = parseFilters({ card: "printed", year: "2025" });
    expect(filtersToQuery(filters)).toBe("?card=printed&year=2025");
    expect(filtersToQuery(parseFilters({}))).toBe("");
  });
});

describe("a person from a row of the list", () => {
  const row = { id: "a", sent_seasons: [2024], printed_seasons: [2024, 2025] };

  it("is printed and sent for the year on screen", () => {
    expect(toPerson(row, 2024)).toMatchObject({ printed: true, sent: true });
    expect(toPerson(row, 2025)).toMatchObject({ printed: true, sent: false });
    expect(toPerson(row, 2023)).toMatchObject({ printed: false, sent: false });
  });

  it("is about this year when no year is given", () => {
    const now = { printed_seasons: [thisYear()], sent: true };
    expect(toPerson(now)).toMatchObject({ printed: true, sent: true });
    expect(toPerson({})).toMatchObject({ printed: false, sent: false });
  });
});

describe("seasonal card details", () => {
  it.each(["signed", "to-sign"])("preserves the %s filter in links", (card) => {
    expect(filtersToQuery(parseFilters({ card, year: "2026" }))).toBe(
      `?card=${card}&year=2026`,
    );
  });
  const row = {
    cards: {
      2025: { signer: "Lucas", message: "Dear Ana,\nHappy holidays!" },
      2026: { signer: "Mikaela", message: "Another year!" },
    },
    signed_seasons: [2025],
    notes: "Private",
  };
  it("keeps the year and the message together", () => {
    expect(toPerson(row, 2025)).toMatchObject({
      ...row.cards[2025],
      signed: true,
      sent: false,
    });
    expect(toPerson(row, 2026)).toMatchObject({
      ...row.cards[2026],
      signed: false,
    });
  });
  it("never defaults a new message to notes or last year's text", () => {
    expect(toPerson(row, 2027)).toMatchObject({
      signer: "",
      message: "",
      signed: false,
      notes: "Private",
    });
  });
  it("does not infer a signature from an existing sent flag", () => {
    expect(toPerson({ sent: true }).signed).toBe(false);
  });
});

describe("personal messages", () => {
  it("combines message status with card status and the selected year", () => {
    for (const message of ["ready", "missing"]) {
      const filters = parseFilters({ message, card: "sent", year: "2025" });
      expect(filtersToQuery(filters)).toBe(
        `?message=${message}&card=sent&year=2025`,
      );
    }
    expect(parseFilters({ message: "invalid" }).message).toBe("");
  });
});
