import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import Logo from "@/components/Logo";
import {
  getSettings,
  getSummary,
  listPeople,
  parseFilters,
} from "@/lib/people";
import { createClient, getUser } from "@/lib/supabase/server";
import AddressBook from "./AddressBook";

export const metadata: Metadata = {
  title: "Address book",
  robots: { index: false, follow: false },
};

export default function PeoplePage({ searchParams }: PageProps<"/people">) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-28 sm:px-8">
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

  const filters = parseFilters(await searchParams);
  const supabase = await createClient();
  const [summary, list, settings] = await Promise.all([
    getSummary(supabase, filters.year),
    listPeople(supabase, filters),
    getSettings(supabase),
  ]);

  return (
    <AddressBook
      email={user.email}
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
        <Logo />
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
