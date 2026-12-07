import { formSpec, ruleFor } from "@/lib/address/rules";

const MAX_LENGTH = {
  name: 200,
  line1: 200,
  line2: 200,
  city: 120,
  region: 120,
  neighborhood: 120,
  postal_code: 20,
};

type AddressField = keyof typeof MAX_LENGTH;

const AUTOCOMPLETE = {
  name: "name",
  line1: "address-line1",
  line2: "address-line2",
  city: "address-level2",
  region: "address-level1",
  neighborhood: "address-level3",
  postal_code: "postal-code",
};

export const INVITE_TOKEN = /^[a-f0-9]{64}$/;

export const SENDER_MAX = 80;

/** Who a request is from, by default: the name line of the return address. */
export function senderName(returnAddress: string): string {
  const [first = ""] = returnAddress.split("\n");
  return first.trim().slice(0, SENDER_MAX);
}

export type InviteKind = "address" | "team";

export function invitePath(kind: InviteKind, token: string) {
  return `/invite/${kind}/${token}`;
}

export function inviteAddressFields(country: string) {
  const spec = formSpec(country);
  const definitions = {
    name: { label: "Name on the envelope", required: true },
    line1: { label: "Street address", required: true },
    line2: { label: "Apartment, suite or floor (optional)", required: false },
    neighborhood: spec.district,
    city: spec.city,
    region: spec.region,
    postal_code: spec.postal,
  };
  const order: AddressField[] = [
    "name",
    "line1",
    "line2",
    "neighborhood",
    "city",
    "region",
    "postal_code",
  ];
  const localOrder: AddressField[] = [
    "postal_code",
    "region",
    "city",
    "neighborhood",
    "line1",
    "line2",
    "name",
  ];
  return (country === "JP" ? localOrder : order).flatMap((name) => {
    const definition = definitions[name];
    if (!definition) return [];
    return [
      {
        name,
        ...definition,
        maxLength: MAX_LENGTH[name],
        autoComplete: AUTOCOMPLETE[name],
        options:
          name === "region"
            ? ruleFor(country).subs?.map(([value, local, latin]) => ({
                value,
                label: local || latin || value,
              }))
            : undefined,
      },
    ];
  });
}
