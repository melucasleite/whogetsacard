import { useMemo, useSyncExternalStore } from "react";
import { UUID } from "@/lib/projects";

const event = "whogetsacard:selection";
const subscribe = (notify: () => void) => {
  window.addEventListener(event, notify);
  return () => window.removeEventListener(event, notify);
};
const empty = () => "[]";
const fallback = new Map<string, string>();

// Filter navigation may remount the book. Keep only IDs, scoped to this tab,
// viewer, project and season. Read the latest snapshot after async bulk actions.
export function useSelection(scope: string) {
  const key = event + ":" + scope;
  function read() {
    if (fallback.has(key)) return fallback.get(key)!;
    try {
      return sessionStorage.getItem(key) ?? empty();
    } catch {
      return empty();
    }
  }
  const snapshot = useSyncExternalStore(subscribe, read, empty);
  const selected = useMemo(() => decode(snapshot), [snapshot]);
  function setSelected(
    next: Set<string> | ((current: Set<string>) => Set<string>),
  ) {
    const ids = typeof next === "function" ? next(decode(read())) : next;
    const data = JSON.stringify([...ids]);
    try {
      if (ids.size) sessionStorage.setItem(key, data);
      else sessionStorage.removeItem(key);
      fallback.delete(key);
    } catch {
      fallback.set(key, data);
    }
    window.dispatchEvent(new Event(event));
  }
  return [selected, setSelected] as const;
}
function decode(raw: string): Set<string> {
  try {
    const ids = JSON.parse(raw);
    if (Array.isArray(ids))
      return new Set(
        ids.filter((id) => typeof id === "string" && UUID.test(id)),
      );
  } catch {}
  return new Set();
}
