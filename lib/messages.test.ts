import { expect, it } from "vitest";
import { hasBody } from "./messages";

it("keeps only nonblank messages and preserves their order and paragraphs", () => {
  const people = ["A\n\nB", null, "", " \n ", "C"].map((body, i) => ({
    id: String(i),
    name: "Friend",
    signer: "Lucas",
    body,
  }));
  expect(people.filter(hasBody).map((person) => person.body)).toEqual([
    "A\n\nB",
    "C",
  ]);
});
