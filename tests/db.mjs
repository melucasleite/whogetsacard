import { PGlite } from "@electric-sql/pglite";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { readFileSync, readdirSync } from "node:fs";
export const owner = "11111111-1111-4111-8111-111111111111";
export const other = "22222222-2222-4222-8222-222222222222";
export async function database() {
  const db = new PGlite({ extensions: { unaccent } });
  await db.exec(`create schema extensions; create schema auth;
create role authenticated; create role anon;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid')::uuid $$;
grant usage on schema auth,extensions to authenticated;
insert into auth.users values ('${owner}', 'owner@example.org'), ('${other}', 'other@example.org');`);
  const dir = new URL("../supabase/migrations/", import.meta.url);
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    try {
      await db.exec(readFileSync(new URL(file, dir), "utf8"));
    } catch (e) {
      throw Error(file + " " + e.message);
    }
  }
  await db.exec(`set role authenticated; set test.uid = '${owner}'`);
  return db;
}
