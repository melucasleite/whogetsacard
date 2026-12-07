"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { projectPath, type ProjectTab } from "@/lib/projects";

export type ProjectChoice = { id: string; owner_email: string | null };

export default function ProjectNavigation({
  project,
  projects,
  tab = "people",
}: {
  project?: string;
  projects: ProjectChoice[];
  tab?: ProjectTab;
}) {
  const router = useRouter();
  const tabs = [
    ["people", "Address book"],
    ["users", "Users"],
    ["invites", "Invites"],
  ] as const;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-line">
      <nav
        aria-label="Project tabs"
        className="flex gap-5 text-sm font-semibold sm:gap-7"
      >
        {(project ? tabs.slice(0, 1) : tabs).map(([id, label]) => (
          <Link
            key={id}
            href={projectPath(project, id)}
            aria-current={tab === id ? "page" : undefined}
            className={`border-b-2 py-3 transition-colors hover:text-ink ${tab === id ? "border-blue text-blue" : "border-transparent text-muted"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {projects.length ? (
        <label className="mb-2 flex min-w-0 items-center gap-2 text-sm text-muted">
          Project
          <select
            value={project ?? ""}
            onChange={(event) =>
              router.push(projectPath(event.target.value || undefined))
            }
            className="field h-9 w-auto min-w-0 max-w-60 truncate text-ink"
          >
            <option value="">My address book</option>
            {projects.map(({ id, owner_email }) => (
              <option key={id} value={id}>
                {owner_email
                  ? `Shared by ${owner_email}`
                  : "Shared address book"}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );
}
