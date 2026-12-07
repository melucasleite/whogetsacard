"use client";

import { useActionState } from "react";
import { joinProject } from "../../actions";

export default function JoinForm({
  token,
  email,
}: {
  token: string;
  email: string | null;
}) {
  const [error, action, pending] = useActionState(
    joinProject.bind(null, token),
    "",
  );

  return (
    <form action={action} className="mt-5 space-y-4">
      {email ? (
        <p className="break-all text-sm text-muted">Signed in as {email}</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Joining…" : "Join address book"}
      </button>
    </form>
  );
}
