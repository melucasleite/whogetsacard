import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { database, owner, other } from "./db.mjs";
let db, a, b;
before(async () => {
  db = await database();
  const { rows } = await db.query(
    "insert into people(name) values ('Ana'),('Bia') returning id",
  );
  [a, b] = rows.map((r) => r.id);
});
after(async () => await db?.close());
const save = (id, year, signer, body) =>
  db.query("select project_save_card($1,$2,$3,$4,$5,true,true,false)", [
    owner,
    id,
    year,
    signer,
    body,
  ]);
const summary = async (year) =>
  (await db.query("select project_summary($1,$2) as stats", [owner, year]))
    .rows[0].stats;
test("saving drafts preserves years, lines and reusable signer names", async () => {
  await save(a, 2025, "Lucas", "Old");
  await save(a, 2026, "Sandra", "Dear Ana,\nThank you!");
  await save(b, 2026, "sandra", "Happy holidays");
  const {
    rows: [row],
  } = await db.query("select * from people_list where id=$1", [a]);
  assert.equal(row.cards[2025].message, "Old");
  assert.equal(row.cards[2026].message, "Dear Ana,\nThank you!");
  assert.deepEqual((await summary(2026)).signers, ["Lucas", "Sandra"]);
  assert.equal((await summary(2026)).signed, 2);
  assert.equal((await summary(2026)).sent, 0);
});
test("bulk signing is idempotent and preserves text and assignments", async () => {
  await save(a, 2024, "Mikaela", "Keep");
  for (const signed of [false, true, true, false]) {
    await db.query("select project_mark_signed($1,$2,$3,2024)", [
      owner,
      [a, b],
      signed,
    ]);
    assert.equal((await summary(2024)).signed, signed ? 2 : 0);
  }
  const {
    rows: [row],
  } = await db.query("select cards from people_list where id=$1", [a]);
  assert.deepEqual(row.cards[2024], { signer: "Mikaela", message: "Keep" });
  assert.equal((await summary(2024)).printed, 1);
});
test("invalid message rolls back the signer and status", async () => {
  await assert.rejects(
    save(a, 2023, "Bad", "a".repeat(2001)),
    /check constraint/,
  );
  const stats = await summary(2023);
  assert.equal(stats.signed, 0);
  assert.equal(stats.signers.includes("Bad"), false);
});
test("unrelated users cannot see, change or assign cards", async () => {
  await save(a, 2022, "Ana", "Private");
  await db.exec(`set test.uid='${other}'`);
  try {
    assert.equal((await summary(2022)).signed, 0);
    assert.deepEqual((await summary(2022)).signers, []);
    await assert.rejects(save(a, 2022, "Intruder", "Changed"), /unavailable/);
    await db.query("select project_mark_signed($1,$2,false,2022)", [
      owner,
      [a],
    ]);
  } finally {
    await db.exec(`set test.uid='${owner}'`);
  }
  assert.equal((await summary(2022)).signed, 1);
});
test("removing a recipient cascades to their seasonal cards", async () => {
  const {
    rows: [{ id }],
  } = await db.query(
    "insert into people(name) values ('Temporary') returning id",
  );
  await save(id, 2021, "Lucas", "Hello");
  await db.query("delete from people where id=$1", [id]);
  assert.equal((await summary(2021)).signed, 0);
});
