import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { INVITE_TOKEN } from "@/lib/invites/address";
import { inviteCopy, isInviteLocale } from "@/lib/invites/locales";
import { OPEN_GRAPH } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import AddressForm from "./AddressForm";

type Props = { params: Promise<{ token: string }> };

// The page and its link preview read the same request once.
const getInvite = cache(async (token: string) => {
  if (!INVITE_TOKEN.test(token)) return { invite: undefined, failed: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_project_invite", {
    invite_token: token,
    invite_kind: "address",
  });
  return { invite: data?.[0], failed: Boolean(error) };
});

/** A link pasted into a chat says who is asking and what for. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { invite } = await getInvite((await params).token);
  if (invite?.status !== "pending") return {};
  const copy = inviteCopy(invite.locale);
  const card = copy.card.replace("{year}", String(invite.year));
  const title = invite.sender ? `${invite.sender}: ${card}` : card;
  return {
    title: { absolute: title },
    description: copy.intro,
    openGraph: { ...OPEN_GRAPH, title, description: copy.intro },
    twitter: { card: "summary_large_image", title, description: copy.intro },
  };
}

export default function AddressInvitePage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <AddressInvite params={params} />
    </Suspense>
  );
}

async function AddressInvite({ params }: Props) {
  const { token } = await params;
  const { invite, failed } = await getInvite(token);
  const locale = isInviteLocale(invite?.locale) ? invite.locale : "en";
  const copy = inviteCopy(locale);
  const open = invite?.status === "pending" && Boolean(invite.country);

  return (
    <section
      lang={locale}
      dir={locale === "ar" || locale === "he" ? "rtl" : undefined}
    >
      <h1 className="font-display text-2xl font-semibold tracking-tight text-balance">
        {open ? copy.card.replace("{year}", String(invite.year)) : copy.title}
      </h1>
      {open && invite.country ? (
        <>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            {invite.sender ? (
              <>
                <dt className="text-muted">{copy.from}</dt>
                <dd dir="auto" className="font-medium">
                  {invite.sender}
                </dd>
              </>
            ) : null}
            {invite.label ? (
              <>
                <dt className="text-muted">{copy.to}</dt>
                <dd dir="auto" className="font-medium">
                  {invite.label}
                </dd>
              </>
            ) : null}
          </dl>
          <p className="mt-4 text-sm leading-relaxed text-muted">
            {copy.intro}
          </p>
          <AddressForm
            token={token}
            country={invite.country}
            locale={locale}
            accepted={invite.accepted}
          />
        </>
      ) : (
        <p className="mt-4 leading-relaxed">
          {failed
            ? copy.retry
            : invite?.status === "completed"
              ? copy.saved
              : copy.unavailable}
        </p>
      )}
    </section>
  );
}
