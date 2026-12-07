"use client";

import { useActionState, useState } from "react";
import { inviteAddressFields } from "@/lib/invites/address";
import { inviteCopy, type InviteLocale } from "@/lib/invites/locales";
import { saveInvitedAddress, startInvite } from "../../actions";

export default function AddressForm({
  token,
  country,
  locale,
  accepted,
}: {
  token: string;
  country: string;
  locale: InviteLocale;
  accepted: boolean;
}) {
  const copy = inviteCopy(locale);
  const [start, startAction, starting] = useActionState(
    startInvite.bind(null, token),
    "waiting",
  );
  const [result, saveAction, saving] = useActionState(
    saveInvitedAddress.bind(null, token),
    "waiting",
  );

  if (result === "unavailable" || start === "unavailable") {
    return (
      <p role="status" className="mt-4 leading-relaxed">
        {copy.unavailable}
      </p>
    );
  }

  if (!accepted) {
    return (
      <form action={startAction} className="mt-5">
        {start === "retry" ? (
          <p role="alert" className="mb-3 text-sm text-bad">
            {copy.retry}
          </p>
        ) : null}
        <button type="submit" className="btn btn-primary" disabled={starting}>
          {starting ? copy.saving : copy.start}
        </button>
      </form>
    );
  }

  const countryLabel = new Intl.DisplayNames([locale], { type: "region" }).of(
    country,
  );
  return (
    <form action={saveAction} className="mt-5 space-y-4">
      <p className="text-sm font-medium">
        {copy.country}{" "}
        <span className="font-normal text-muted">{countryLabel}</span>
      </p>
      {inviteAddressFields(country).map(
        ({ name, required, maxLength, autoComplete, options, label }) => {
          // React resets uncontrolled fields after an action resolves. Keep each
          // value on a temporary failure so the recipient can retry.
          return (
            <AddressInput
              key={name}
              {...{ name, required, maxLength, autoComplete, options }}
              label={locale === "en" ? label : copy[name]}
            />
          );
        },
      )}
      {result === "incomplete" || result === "retry" ? (
        <p role="alert" className="text-sm text-bad">
          {copy[result]}
        </p>
      ) : null}
      <button type="submit" className="btn btn-primary" disabled={saving}>
        {saving ? copy.saving : copy.submit}
      </button>
    </form>
  );
}

function AddressInput({
  name,
  label,
  options,
  ...constraints
}: {
  name: string;
  label: string;
  options?: { value: string; label: string }[];
  required: boolean;
  maxLength: number;
  autoComplete: string;
}) {
  const [value, setValue] = useState("");
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      {options?.length ? (
        <select
          className="field"
          name={name}
          required={constraints.required}
          autoComplete={constraints.autoComplete}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        >
          <option value="" />
          {options.map((entry) => (
            <option key={entry.value} value={entry.value}>
              {entry.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          className="field"
          name={name}
          dir="auto"
          {...constraints}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      )}
    </label>
  );
}
