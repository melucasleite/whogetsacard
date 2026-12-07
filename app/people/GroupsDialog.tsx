"use client";

import { useState, useTransition } from "react";
import { TrashIcon } from "@/components/icons";
import Modal from "@/components/Modal";
import type { Group } from "@/lib/people";
import { addToGroup, deleteGroup, renameGroup, type Result } from "./actions";

export default function GroupsDialog({
  groups,
  project,
  onClose,
}: {
  project?: string;
  groups: Group[];
  onClose: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [name, setName] = useState("");

  const run = (action: () => Promise<Result>) =>
    startTransition(async () => {
      setError("");
      const result = await action();
      if (!result.ok) setError(result.error);
    });

  return (
    <Modal title="Groups" onClose={onClose} className="max-w-md">
      <p className="text-sm leading-relaxed text-muted">
        Groups are optional labels like Family or Friends. A person can be in
        several.
      </p>
      <ul className="mt-4 flex flex-col gap-2">
        {groups.map((group) => (
          <li key={group.id} className="flex items-center gap-2">
            <input
              aria-label={`Name of ${group.name}`}
              defaultValue={group.name}
              maxLength={40}
              onBlur={(e) => {
                const next = e.target.value.trim();
                if (next && next !== group.name) {
                  run(() => renameGroup(group.id, next, project));
                } else {
                  e.target.value = group.name;
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              className="field"
            />
            <span className="w-20 shrink-0 text-right text-sm text-muted">
              {group.count} {group.count === 1 ? "person" : "people"}
            </span>
            <button
              type="button"
              aria-label={`Delete ${group.name}`}
              disabled={isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `Delete the group ${group.name}? The people in it stay in your address book.`,
                  )
                ) {
                  run(() => deleteGroup(group.id, project));
                }
              }}
              className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-bad/8 hover:text-bad"
            >
              <TrashIcon size={16} />
            </button>
          </li>
        ))}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          run(() => addToGroup([], { name }, project));
          setName("");
        }}
        className="mt-4 flex gap-2"
      >
        <input
          aria-label="New group name"
          placeholder="New group"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="field"
        />
        <button type="submit" disabled={isPending} className="btn btn-quiet">
          Add
        </button>
      </form>
      {error ? (
        <p className="mt-3 text-sm text-bad" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
