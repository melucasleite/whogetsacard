import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { UUID } from "@/lib/projects";
import { envelopeFonts } from "@/components/fonts";
import MessagePrint from "./MessagePrint";
import PrintView from "./PrintView";

export const metadata: Metadata = {
  title: "Print cards",
  robots: { index: false, follow: false },
};

export default function PrintPage({ searchParams }: PageProps<"/print">) {
  return (
    <main className={`flex-1 ${envelopeFonts}`}>
      <Suspense fallback={null}>
        <PrintProject searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function PrintProject({
  searchParams,
}: Pick<PageProps<"/print">, "searchParams">) {
  const { project, job } = await searchParams;
  if (
    project !== undefined &&
    (typeof project !== "string" || !UUID.test(project))
  )
    notFound();
  if (job === "messages")
    return <MessagePrint key={project ?? "personal"} project={project} />;
  return <PrintView key={project ?? "personal"} project={project} />;
}
