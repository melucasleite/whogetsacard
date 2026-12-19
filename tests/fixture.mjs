// Local-only Supabase HTTP fixture. The application uses its production clients,
// server actions and SQL functions. No hosted users or credentials are involved.
import { createServer } from "node:http";
import { database, owner } from "./db.mjs";
const db = await database();
const query = async (sql, args = []) => (await db.query(sql, args)).rows;
const [{ id: ana }, { id: ben }] = await query(
  "insert into people(name,line1,notes) values ('Ana','1 Main St','Private note'),('Ben','2 Main St',''),('Cam','3 Main St','') returning id",
);
const [{ id: friends }, { id: family }] = await query(
  "insert into groups(name) values ('Friends'), ('Family') returning id",
);
await query(
  "insert into person_groups(person_id,group_id) values ($1,$2),($3,$4)",
  [ana, friends, ben, family],
);
await query(
  "select project_save_card($1,$2,current_season(),'Lucas','Hi Ana!',true,false,false)",
  [owner, ana],
);
await query(
  "select project_save_card($1,$2,current_season(),'Mikaela','Hi Ben!',false,false,false)",
  [owner, ben],
);
createServer(async (req, res) => {
  const { pathname, searchParams: p } = new URL(req.url, "http://localhost");
  const reply = (data, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  try {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw || "{}");
    switch (pathname) {
      case "/":
        return reply({});
      case "/auth/v1/user":
        return reply({
          id: owner,
          email: "owner@example.org",
          aud: "authenticated",
        });
      case "/rest/v1/rpc/shared_projects":
        return reply([]);
      case "/rest/v1/settings":
        return reply([]);
      case "/rest/v1/rpc/project_summary":
        return reply(
          (
            await query("select project_summary($1,$2) as stats", [
              owner,
              body.for_season ?? null,
            ])
          )[0].stats,
        );
      case "/rest/v1/people_list": {
        let rows = await query("select * from people_list order by name_key");
        for (const term of p.getAll("search"))
          rows = rows.filter((row) => row.search.includes(term.slice(7, -1)));
        if (p.has("group_ids"))
          rows = rows.filter((row) =>
            row.group_ids.includes(p.get("group_ids").slice(4, -1)),
          );
        res.setHeader("content-range", `0-${rows.length - 1}/${rows.length}`);
        return reply(rows);
      }
      case "/rest/v1/people":
        return reply([{ id: p.get("id").slice(3) }]);
      case "/rest/v1/person_groups":
        return reply(
          await query("select group_id from person_groups where person_id=$1", [
            p.get("person_id").slice(3),
          ]),
        );
      case "/rest/v1/rpc/project_save_card":
        await query("select project_save_card($1,$2,$3,$4,$5,$6,$7,$8)", [
          body.project,
          body.recipient,
          body.for_season,
          body.signer_name,
          body.body,
          body.is_printed,
          body.is_signed,
          body.is_sent,
        ]);
        return reply(null, 204);
      case "/rest/v1/rpc/project_mark_signed":
        await query("select project_mark_signed($1,$2,$3,$4)", [
          body.project,
          body.ids,
          body.signed,
          body.for_season,
        ]);
        return reply(null, 204);
      case "/rest/v1/rpc/project_people_by_ids":
        return reply(
          await query("select * from project_people_by_ids($1,$2)", [
            body.project,
            body.ids,
          ]),
        );
      default:
        throw Error(req.url);
    }
  } catch (err) {
    console.error(err.message);
    reply({ message: err.message }, 500);
  }
}).listen(54888, "127.0.0.1");
