import Link from "next/link";
import Logo from "@/components/Logo";
import type { Database } from "@/lib/db/types";
import { countryName } from "@/lib/address/rules";
import { senderName, type InviteKind } from "@/lib/invites/address";
import { INVITE_LANGUAGES } from "@/lib/invites/locales";
import { getSettings, PAGE_SIZE } from "@/lib/people";
import type { createClient, SessionUser } from "@/lib/supabase/server";
import { ManageInvite, NewInviteButton } from "./InviteButtons";
import ProjectNavigation, { type ProjectChoice } from "./ProjectNavigation";

type Client = Awaited<ReturnType<typeof createClient>>;
type InviteRow =
  Database["public"]["Functions"]["project_invites"]["Returns"][number];
const date = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

function displayDate(value: string) {
  return date.format(new Date(value));
}

function adminPath(tab: "users" | "invites", kind?: InviteKind, page = 1) {
  const params = new URLSearchParams({ tab });
  if (kind) params.set("type", kind);
  if (page > 1) params.set("page", String(page));
  return `/people?${params}`;
}

export default function ProjectAdmin({
  supabase,
  owner,
  projects,
  tab,
  page,
  kind,
}: {
  supabase: Client;
  owner: SessionUser;
  projects: ProjectChoice[];
  tab: "users" | "invites";
  page: number;
  kind?: InviteKind;
}) {
  return (
    <>
      <header className="flex h-16 items-center justify-between gap-4">
        <Link href="/people" aria-label="Address book home">
          <Logo compact />
        </Link>
        <form
          action="/auth/signout"
          method="post"
          className="flex items-center gap-4 text-sm text-muted"
        >
          {owner.email ? (
            <span className="hidden truncate sm:block">{owner.email}</span>
          ) : null}
          <button
            type="submit"
            className="rounded-md font-medium transition-colors hover:text-ink"
          >
            Sign out
          </button>
        </form>
      </header>
      <ProjectNavigation projects={projects} tab={tab} />
      {tab === "users" ? (
        <Users supabase={supabase} owner={owner} page={page} />
      ) : (
        <Invites
          supabase={supabase}
          project={owner.id}
          kind={kind}
          page={page}
        />
      )}
    </>
  );
}

async function Users({
  supabase,
  owner,
  page,
}: {
  supabase: Client;
  owner: SessionUser;
  page: number;
}) {
  const offset = (page - 1) * PAGE_SIZE;
  const { data, error } = await supabase
    .rpc("project_users")
    .range(offset, offset + PAGE_SIZE);
  const members = data?.slice(0, PAGE_SIZE) ?? [];
  const ownerRow = { id: owner.id, email: owner.email, joined_at: null };
  const rows = page === 1 ? [ownerRow, ...members] : members;

  return (
    <section className="mt-7 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          Users
        </h1>
        <div className="flex flex-wrap items-center gap-5">
          <Link
            href={adminPath("invites", "team")}
            className="text-sm font-semibold text-blue hover:underline"
          >
            Team invites
          </Link>
          <NewInviteButton kind="team" />
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-bad">
          The user list couldn’t be loaded. Refresh to try again.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto rounded-card border border-line bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-bg text-muted">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Email
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Access
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Joined
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ id, email, joined_at }) => (
                  <tr key={id}>
                    <td className="break-all px-5 py-4 font-medium">
                      {email ?? "Email unavailable"}
                    </td>
                    <td className="px-5 py-4">
                      {id === owner.id ? "Owner" : "Editor"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-muted">
                      {joined_at ? displayDate(joined_at) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {members.length === 0 ? (
            <p className="text-sm text-muted">
              No teammates have joined on this page.
            </p>
          ) : null}
          <AdminPages
            page={page}
            more={Boolean(data && data.length > PAGE_SIZE)}
            href={(p) => adminPath("users", undefined, p)}
          />
        </>
      )}
    </section>
  );
}

async function Invites({
  supabase,
  project,
  kind,
  page,
}: {
  supabase: Client;
  project: string;
  kind?: InviteKind;
  page: number;
}) {
  const [{ data, error }, settings] = await Promise.all([
    supabase.rpc("project_invites", {
      page_offset: (page - 1) * PAGE_SIZE,
      invite_kind: kind,
    }),
    getSettings(supabase, project),
  ]);

  return (
    <section className="mt-7 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          Invites
        </h1>
        <div className="flex flex-wrap gap-2">
          {kind !== "team" ? (
            <NewInviteButton
              kind="address"
              defaultCountry={settings.from_country}
              defaultSender={senderName(settings.return_address)}
              onInvitesTab
            />
          ) : null}
          {kind !== "address" ? (
            <NewInviteButton kind="team" onInvitesTab />
          ) : null}
        </div>
      </div>
      <nav
        aria-label="Invite type"
        className="flex flex-wrap items-center gap-2"
      >
        {(
          [
            [undefined, "All invites"],
            ["address", "Address requests"],
            ["team", "Team signup"],
          ] as const
        ).map(([type, label]) => (
          <Link
            key={label}
            href={adminPath("invites", type)}
            aria-current={type === kind ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium ${type === kind ? "border-blue bg-blue text-white" : "border-line bg-surface hover:border-muted"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {error ? (
        <p role="alert" className="text-sm text-bad">
          The invitation list couldn’t be loaded. Refresh to try again.
        </p>
      ) : data?.length ? (
        <div className="overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-bg text-muted">
              <tr>
                {[
                  "Invitation",
                  "Acceptance",
                  "Completion",
                  "Link status",
                  "Actions",
                ].map((label) => (
                  <th
                    key={label}
                    scope="col"
                    className="px-5 py-3 font-semibold"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.slice(0, PAGE_SIZE).map((invite) => (
                <InviteRecord key={invite.id} invite={invite} />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-card border border-line bg-surface px-5 py-7 text-sm text-muted">
          {page === 1
            ? "No invitations here yet."
            : "No invitations on this page."}
        </p>
      )}
      <AdminPages
        page={page}
        more={Boolean(data && data.length > PAGE_SIZE)}
        href={(p) => adminPath("invites", kind, p)}
      />
    </section>
  );
}

function InviteRecord({ invite }: { invite: InviteRow }) {
  const kind = invite.kind === "team" ? "team" : "address";
  const locale = INVITE_LANGUAGES.find(([code]) => code === invite.locale)?.[1];
  const status =
    {
      completed: "Used",
      revoked: "Revoked",
      expired: "Expired",
      pending: "Active",
    }[invite.status] ?? "Unavailable";

  return (
    <tr>
      <td className="min-w-40 px-5 py-4">
        <p className="break-words font-semibold">{invite.label}</p>
        <p className="mt-1 text-xs text-muted">
          {kind === "team"
            ? "Team signup"
            : [
                invite.country
                  ? countryName(invite.country)
                  : "Address request",
                locale,
              ]
                .filter(Boolean)
                .join(" · ")}
        </p>
      </td>
      <td className="whitespace-nowrap px-5 py-4">
        {invite.accepted_at ? (
          <>
            <p>Accepted</p>
            <p className="text-xs text-muted">
              {displayDate(invite.accepted_at)}
            </p>
          </>
        ) : (
          <span className="text-muted">Awaiting acceptance</span>
        )}
      </td>
      <td className="whitespace-nowrap px-5 py-4">
        {invite.completed_at ? (
          <>
            <p>{kind === "team" ? "Joined" : "Address saved"}</p>
            <p className="text-xs text-muted">
              {invite.member_email ?? displayDate(invite.completed_at)}
            </p>
          </>
        ) : (
          <span className="text-muted">
            {kind === "team" ? "Awaiting signup" : "Awaiting address"}
          </span>
        )}
      </td>
      <td className="whitespace-nowrap px-5 py-4">
        {status}
        {status === "Active" ? (
          <p className="text-xs text-muted">
            Expires {displayDate(invite.expires_at)}
          </p>
        ) : null}
      </td>
      <td className="whitespace-nowrap px-5 py-4">
        {status === "Active" ? (
          <ManageInvite id={invite.id} kind={kind} />
        ) : (
          "—"
        )}
      </td>
    </tr>
  );
}

function AdminPages({
  page,
  more,
  href,
}: {
  page: number;
  more: boolean;
  href: (page: number) => string;
}) {
  if (page === 1 && !more) return null;
  return (
    <nav
      aria-label="Pages"
      className="flex items-center justify-center gap-4 text-sm"
    >
      {page > 1 ? (
        <Link href={href(page - 1)} className="btn btn-quiet">
          Previous
        </Link>
      ) : null}
      <span>Page {page}</span>
      {more ? (
        <Link href={href(page + 1)} className="btn btn-quiet">
          Next
        </Link>
      ) : null}
    </nav>
  );
}
