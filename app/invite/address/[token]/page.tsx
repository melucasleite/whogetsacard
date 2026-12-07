import { Suspense } from "react";
import { INVITE_TOKEN } from "@/lib/invites/address";
import { inviteCopy, isInviteLocale } from "@/lib/invites/locales";
import { createClient } from "@/lib/supabase/server";
import AddressForm from "./AddressForm";

type Props = { params: Promise<{ token: string }> };

export default function AddressInvitePage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <AddressInvite params={params} />
    </Suspense>
  );
}

async function AddressInvite({ params }: Props) {
  const { token } = await params;
  const supabase = await createClient();
  const { data, error } = INVITE_TOKEN.test(token)
    ? await supabase.rpc("get_project_invite", {
        invite_token: token,
        invite_kind: "address",
      })
    : { data: null, error: null };
  const invite = data?.[0];
  const locale = isInviteLocale(invite?.locale) ? invite.locale : "en";
  const copy = inviteCopy(locale);

  return (
    <section
      lang={locale}
      dir={locale === "ar" || locale === "he" ? "rtl" : undefined}
    >
      <h1 className="font-display text-2xl font-semibold tracking-tight">
        {copy.title}
      </h1>
      {invite?.status === "pending" && invite.country ? (
        <>
          <p className="mt-3 text-sm leading-relaxed text-muted">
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
          {error
            ? copy.retry
            : invite?.status === "completed"
              ? copy.saved
              : copy.unavailable}
        </p>
      )}
    </section>
  );
}
