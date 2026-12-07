export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ProjectTab = "people" | "users" | "invites";

export function projectPath(project?: string, tab: ProjectTab = "people") {
  const params = new URLSearchParams();
  if (project) params.set("project", project);
  if (tab !== "people") params.set("tab", tab);
  return params.size ? `/people?${params}` : "/people";
}
