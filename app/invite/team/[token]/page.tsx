import Link from "next/link";
import { Suspense } from "react";
import { INVITE_TOKEN } from "@/lib/invites/address";
import { projectPath } from "@/lib/projects";
import { createClient, getUser } from "@/lib/supabase/server";
import LoginForm from "../../../login/LoginForm";
import JoinForm from "./JoinForm";

type Props = { params: Promise<{ token: string }> };

export default function TeamInvitePage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <TeamInvite params={params} />
    </Suspense>
  );
}

async function TeamInvite({ params }: Props) {
  const { token } = await params;
  const supabase = await createClient();
  const [{ data, error }, user] = await Promise.all([
    INVITE_TOKEN.test(token)
      ? supabase.rpc("get_project_invite", {
          invite_token: token,
          invite_kind: "team",
        })
      : { data: null, error: null },
    getUser(),
  ]);
  const invite = data?.[0];

  return (
    <>
      <h1 className="font-display text-2xl font-semibold tracking-tight">
        Join an address book
      </h1>
      {invite?.joined_project ? (
        <Link
          className="btn btn-primary mt-5"
          href={projectPath(invite.joined_project)}
        >
          Open shared address book
        </Link>
      ) : invite?.status === "pending" ? (
        <>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Join to work in the same address book as the person who invited you.
          </p>
          {user ? (
            <JoinForm token={token} email={user.email} />
          ) : (
            <div className="mt-5">
              <LoginForm teamInvite />
            </div>
          )}
        </>
      ) : (
        <p className="mt-4 text-muted">
          {error
            ? "The invitation couldn’t be loaded. Try again."
            : "This invitation link is no longer available."}
        </p>
      )}
    </>
  );
}
