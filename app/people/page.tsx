import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import Logo from "@/components/Logo";
import {
  getSettings,
  getSummary,
  listPeople,
  parseFilters,
} from "@/lib/people";
import { UUID } from "@/lib/projects";
import { createClient, getUser } from "@/lib/supabase/server";
import AddressBook from "./AddressBook";
import ProjectAdmin from "./ProjectAdmin";

export const metadata: Metadata = {
  title: "Address book",
  robots: { index: false, follow: false },
};

export default function PeoplePage({ searchParams }: PageProps<"/people">) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-60 sm:px-8 sm:pb-40 lg:pb-28">
      <Suspense fallback={<Skeleton />}>
        <Book searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Book({
  searchParams,
}: Pick<PageProps<"/people">, "searchParams">) {
  const user = await getUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const requested = params.project;
  if (
    requested !== undefined &&
    (typeof requested !== "string" || !UUID.test(requested))
  )
    notFound();
  const project =
    requested?.toLowerCase() === user.id ? undefined : requested?.toLowerCase();
  const supabase = await createClient();
  const { data: projects, error } = await supabase.rpc("shared_projects");
  if (error) throw new Error("Couldn’t load your projects.");
  if (project && !projects.some(({ id }) => id === project)) notFound();

  const filters = parseFilters(params);
  if (!project && (params.tab === "users" || params.tab === "invites")) {
    return (
      <ProjectAdmin
        supabase={supabase}
        owner={user}
        projects={projects}
        tab={params.tab}
        page={Math.min(filters.page, 100000)}
        kind={
          params.type === "address" || params.type === "team"
            ? params.type
            : undefined
        }
      />
    );
  }

  const projectId = project ?? user.id;
  const [summary, list, settings] = await Promise.all([
    getSummary(supabase, projectId, filters.year),
    listPeople(supabase, projectId, filters),
    getSettings(supabase, projectId),
  ]);

  return (
    <AddressBook
      key={projectId + summary.season}
      selectionKey={user.id + ":" + projectId + ":" + summary.season}
      email={user.email}
      project={project}
      projects={projects}
      summary={summary}
      people={list.people}
      total={list.total}
      filters={{ ...filters, page: list.page }}
      settings={settings}
    />
  );
}

function Skeleton() {
  return (
    <div aria-hidden>
      <div className="flex h-16 items-center">
        <Logo compact />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1.5fr_1fr]">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-[7.25rem] rounded-card border border-line bg-surface"
          />
        ))}
      </div>
      <div className="mt-8 h-11 rounded-field border border-line bg-surface" />
      <div className="mt-4 h-96 rounded-card border border-line bg-surface" />
    </div>
  );
}
