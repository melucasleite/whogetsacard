"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Envelope from "@/components/Envelope";
import Modal from "@/components/Modal";
import {
  formatEnvelope,
  normalizePostal,
  type Address,
} from "@/lib/address/format";
import { lookupPostalCode, type AddressPatch } from "@/lib/address/lookup";
import { COUNTRIES, formSpec, type FormSpec } from "@/lib/address/rules";
import {
  NOTES_MAX,
  MESSAGE_MAX,
  type Group,
  type Person,
  type Settings,
} from "@/lib/people";
import AddressSearch from "./AddressSearch";
import { deletePeople, savePerson } from "./actions";

type FieldKey = keyof Omit<Address, "name" | "country">;

/** Street-line wording and field order for the countries that differ. */
const LOCAL: Record<
  string,
  {
    line1?: [label: string, placeholder: string];
    line2?: [label: string, placeholder: string];
    order?: FieldKey[];
  }
> = {
  BR: {
    line1: ["Street and number", "Rua Harmonia, 445"],
    line2: ["Complement", "Apto 82"],
    order: ["postal_code", "line1", "line2", "neighborhood", "city", "region"],
  },
  ES: {
    line1: ["Street and number", "Calle de Fuencarral, 78"],
    line2: ["Floor and door", "3º B"],
  },
  JP: {
    line1: ["Area and block", "4-12-10 Jingumae, or 神宮前4-12-10"],
    line2: ["Building and room", "Maison Aoyama 302"],
    order: ["postal_code", "region", "city", "line1", "line2", "neighborhood"],
  },
};

const DEFAULT_ORDER: FieldKey[] = [
  "line1",
  "line2",
  "neighborhood",
  "city",
  "region",
  "postal_code",
];

const blank = (country: string): Address => ({
  name: "",
  country,
  line1: "",
  line2: "",
  neighborhood: "",
  city: "",
  region: "",
  postal_code: "",
});

const postalKey = (a: Address) =>
  `${a.country}:${normalizePostal(a.country, a.postal_code)}`;

export default function PersonDialog({
  person,
  project,
  onInvite,
  groups,
  signers,
  onDeleted,
  settings,
  season,
  defaultCountry,
  onClose,
}: {
  project?: string;
  onInvite?: (person: Person) => void;
  /** The person to edit, or null to add someone. */
  person: Person | null;
  groups: Group[];
  signers: string[];
  onDeleted: (id: string) => void;
  settings: Settings;
  /** The year on screen: the one the card details are about. */
  season: number;
  defaultCountry: string;
  onClose: (changed: boolean) => void;
}) {
  const [draft, setDraft] = useState<Address>(() =>
    person ? { ...person } : blank(defaultCountry),
  );
  const [groupIds, setGroupIds] = useState<string[]>(person?.groupIds ?? []);
  const [newGroups, setNewGroups] = useState<string[]>([]);
  const [groupDraft, setGroupDraft] = useState("");
  const [notes, setNotes] = useState(person?.notes ?? "");
  const [signed, setSigned] = useState(person?.signed ?? false);
  const signerChoices = Array.from(
    new Map(
      [...signers, "Lucas", "Mikaela"].map((name) => [
        name.toLowerCase(),
        name,
      ]),
    ).values(),
  );
  const [signer, setSigner] = useState(person?.signer ?? "");
  const [message, setMessage] = useState(person?.message ?? "");
  const [printed, setPrinted] = useState(person?.printed ?? false);
  const [sent, setSent] = useState(person?.sent ?? false);
  const [busy, setBusy] = useState<"" | "save" | "delete">("");
  const [error, setError] = useState("");
  const [postalNote, setPostalNote] = useState("");
  // The postal code that is already reflected in the form, so opening an
  // existing person does not look their code up again.
  const lookedUp = useRef(person ? postalKey(person) : "");

  const spec = useMemo(() => formSpec(draft.country), [draft.country]);
  const local = LOCAL[draft.country] ?? {};
  const set = (key: keyof Address, value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  function changeCountry(country: string) {
    const next = formSpec(country);
    setPostalNote("");
    setDraft((d) => ({
      ...d,
      country,
      // A state from the old country means nothing in the new one.
      region:
        next.region?.options &&
        !next.region.options.some((o) => o.value === d.region)
          ? ""
          : d.region,
      neighborhood: next.district ? d.neighborhood : "",
    }));
  }

  function applySearch(patch: AddressPatch) {
    setPostalNote("");
    const next = { ...draft, ...patch, line2: draft.line2 };
    lookedUp.current = postalKey(next);
    setDraft(next);
  }

  // Look a postal code up once it is complete: a CEP fills in the street,
  // bairro, city and state; elsewhere it fills in the city and state.
  const { country, postal_code } = draft;
  useEffect(() => {
    const code = normalizePostal(country, postal_code);
    const key = `${country}:${code}`;
    if (!code || key === lookedUp.current) return;
    if (!spec.postal?.pattern?.test(code)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      lookedUp.current = key;
      try {
        const found = await lookupPostalCode(country, code, controller.signal);
        if (controller.signal.aborted) return;
        if (!found) {
          setPostalNote(
            country === "BR" ? "No address found for that CEP." : "",
          );
          return;
        }
        // A CEP pins down the city, state and bairro, so it wins over what
        // was typed. Other countries only fill the gaps.
        const strict = country === "BR";
        const merge = (typed: string, looked = "") =>
          strict ? looked || typed : typed || looked;
        setDraft((d) => ({
          ...d,
          postal_code: found.postal_code ?? d.postal_code,
          line1: d.line1 || found.line1 || "",
          neighborhood: merge(d.neighborhood, found.neighborhood),
          city: merge(d.city, found.city),
          region: merge(d.region, found.region),
        }));
        const place = [found.city, found.region].filter(Boolean).join(", ");
        setPostalNote(place ? `Filled in from the code: ${place}.` : "");
      } catch {
        // The lookup is a convenience; typing the fields in still works.
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [country, postal_code, spec]);

  function addGroupDraft() {
    const name = groupDraft.replace(/\s+/g, " ").trim().slice(0, 40);
    setGroupDraft("");
    if (!name) return;
    const existing = groups.find(
      (g) => g.name.toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      setGroupIds((ids) => [...new Set([...ids, existing.id])]);
    } else if (!newGroups.some((g) => g.toLowerCase() === name.toLowerCase())) {
      setNewGroups((all) => [...all, name]);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy("save");
    setError("");
    const pendingGroup = groupDraft.replace(/\s+/g, " ").trim();
    const result = await savePerson(
      {
        ...draft,
        id: person?.id,
        groupIds,
        notes,
        newGroups: pendingGroup ? [...newGroups, pendingGroup] : newGroups,
        printed,
        signed,
        signer,
        message,
        sent,
        year: season,
      },
      project,
    );
    if (!result.ok) {
      setError(result.error);
      setBusy("");
      return;
    }
    try {
      localStorage.setItem("whogetsacard:country", draft.country);
    } catch {}
    onClose(true);
  }

  async function remove() {
    if (!person) return;
    if (!window.confirm(`Remove ${person.name} from your address book?`))
      return;
    setBusy("delete");
    const result = await deletePeople([person.id], project);
    if (!result.ok) {
      setError(result.error);
      setBusy("");
      return;
    }
    onDeleted(person.id);
    onClose(true);
  }

  const lines = formatEnvelope(
    { ...draft, name: draft.name || "Name on the envelope" },
    settings.from_country,
  );
  const postal = normalizePostal(draft.country, draft.postal_code);
  const postalOdd =
    Boolean(postal) &&
    spec.postal?.pattern &&
    !spec.postal.pattern.test(postal);

  return (
    <Modal
      title={person ? "Edit person" : "Add a person"}
      onClose={() => onClose(false)}
      className="max-w-4xl"
    >
      <form
        onSubmit={save}
        className="grid gap-x-10 gap-y-6 md:grid-cols-[minmax(0,1fr)_348px]"
      >
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Name on the envelope
            <input
              required
              autoFocus={!person}
              maxLength={200}
              placeholder="The Cohen Family"
              value={draft.name}
              onChange={(e) => set("name", e.target.value)}
              className="field"
            />
          </label>

          <AddressSearch onPick={applySearch} />

          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Country
            <select
              value={draft.country}
              onChange={(e) => changeCountry(e.target.value)}
              className="field"
            >
              {COUNTRIES.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-6 gap-x-3 gap-y-4">
            {(local.order ?? DEFAULT_ORDER).map((key) => (
              <AddressField
                key={key}
                field={key}
                spec={spec}
                local={local}
                value={draft[key]}
                onChange={(value) => set(key, value)}
                note={
                  key === "postal_code"
                    ? postalOdd
                      ? `That doesn't look like a code from this country${spec.postal?.example ? ` (they look like ${spec.postal.example})` : ""}.`
                      : postalNote
                    : ""
                }
              />
            ))}
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium">Groups</legend>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {groups.map((group) => {
                const on = groupIds.includes(group.id);
                return (
                  <button
                    key={group.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setGroupIds((ids) =>
                        on
                          ? ids.filter((id) => id !== group.id)
                          : [...ids, group.id],
                      )
                    }
                    className={`h-8 rounded-full border px-3 text-sm transition-colors ${
                      on
                        ? "border-blue bg-blue text-white"
                        : "border-line bg-surface text-ink hover:border-muted"
                    }`}
                  >
                    {group.name}
                  </button>
                );
              })}
              {newGroups.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed
                  onClick={() =>
                    setNewGroups((all) => all.filter((g) => g !== name))
                  }
                  className="h-8 rounded-full border border-blue bg-blue px-3 text-sm text-white"
                >
                  {name}
                </button>
              ))}
              <input
                aria-label="New group"
                placeholder={groups.length ? "New group" : "Family, Friends…"}
                maxLength={40}
                value={groupDraft}
                onChange={(e) => setGroupDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addGroupDraft();
                  }
                }}
                onBlur={addGroupDraft}
                className="h-8 w-36 rounded-full border border-dashed border-muted/50 bg-transparent px-3 text-sm outline-none placeholder:text-muted/70 focus:border-blue"
              />
            </div>
          </fieldset>

          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Notes (optional)
            <textarea
              rows={2}
              maxLength={NOTES_MAX}
              placeholder="Include the family photo. Mention the new baby."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="field h-auto min-h-18 resize-y py-2.5 leading-snug"
            />
            <span className="text-xs font-normal text-muted">
              A reminder for you. It never prints on the envelope.
            </span>
          </label>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium">
              Who signs the {season} card?
            </legend>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {signerChoices.map((name) => {
                const active = signer === name;
                return (
                  <button
                    type="button"
                    key={name}
                    aria-pressed={active}
                    onClick={() => setSigner(active ? "" : name)}
                    className={`min-h-8 max-w-full break-words rounded-full border px-3 text-sm transition-colors ${active ? "border-blue bg-blue text-white" : "border-line bg-surface text-ink hover:border-muted"}`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
            <input
              className="field"
              aria-label="Signer name"
              placeholder="Add a new signer"
              maxLength={60}
              value={signer}
              onChange={(e) => setSigner(e.target.value)}
            />
            <span className="text-xs text-muted">
              Saving a new name makes it available for other cards.
            </span>
          </fieldset>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Card message ({season})
            <textarea
              className="field h-auto min-h-24 resize-y py-2.5 leading-snug"
              rows={4}
              maxLength={MESSAGE_MAX}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write a personal message…"
            />
            <span className="text-xs font-normal text-muted">
              Only this text prints in the message job. Leave room for a
              handwritten signature.
            </span>
          </label>
          <div className="flex flex-col gap-2.5">
            <label className="flex items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox"
                checked={printed}
                onChange={(e) => setPrinted(e.target.checked)}
                className="size-4 accent-(--blue)"
              />
              The {season} envelope is printed
            </label>
            <label className="flex items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox"
                checked={signed}
                onChange={(e) => setSigned(e.target.checked)}
                className="size-4 accent-(--blue)"
              />
              The {season} card is signed
            </label>
            <label className="flex items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox"
                checked={sent}
                onChange={(e) => setSent(e.target.checked)}
                className="size-4 accent-(--blue)"
              />
              The {season} card is sent
            </label>
          </div>
        </div>

        <div className="flex flex-col gap-3 md:sticky md:top-0 md:self-start">
          <p className="text-sm font-medium">On the envelope</p>
          <div className="overflow-hidden rounded-lg border border-line shadow-paper [zoom:0.44] sm:[zoom:0.5]">
            <Envelope
              lines={lines}
              style={settings.envelope_style}
              size={{
                width: settings.envelope_width,
                height: settings.envelope_height,
              }}
            />
          </div>
          <p className="text-xs leading-relaxed text-muted">
            Written the way {countryLabel(draft.country)} writes addresses.
            {settings.from_country !== draft.country
              ? " The country goes on the last line because this card crosses a border."
              : ""}
          </p>
        </div>

        <div className="sticky bottom-0 -mx-6 -mb-6 flex flex-wrap items-center gap-3 border-t border-line bg-bg px-6 py-4 md:col-span-2">
          <button
            type="submit"
            disabled={busy !== ""}
            className="btn btn-primary"
          >
            {busy === "save" ? "Saving…" : person ? "Save" : "Add person"}
          </button>
          <button
            type="button"
            onClick={() => onClose(false)}
            className="btn btn-quiet"
          >
            Cancel
          </button>
          {person && onInvite ? (
            <button
              type="button"
              onClick={() => onInvite(person)}
              disabled={busy !== ""}
              className="btn btn-quiet"
            >
              Request updated address
            </button>
          ) : null}
          {person ? (
            <button
              type="button"
              onClick={remove}
              disabled={busy !== ""}
              className="btn ml-auto text-bad hover:bg-bad/8"
            >
              {busy === "delete" ? "Removing…" : "Remove"}
            </button>
          ) : null}
          {error ? (
            <p className="w-full text-sm text-bad" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}

function countryLabel(code: string): string {
  const name = COUNTRIES.find(([c]) => c === code)?.[1] ?? code;
  return /^(United|Netherlands|Philippines|Bahamas)/.test(name)
    ? `the ${name}`
    : name;
}

function AddressField({
  field,
  spec,
  local,
  value,
  onChange,
  note,
}: {
  field: FieldKey;
  spec: FormSpec;
  local: (typeof LOCAL)[string];
  value: string;
  onChange: (value: string) => void;
  note: string;
}) {
  const wrap = (span: string, label: string, control: React.ReactNode) => (
    <div className={`flex flex-col gap-1.5 ${span}`}>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        {label}
        {control}
      </label>
      {note ? (
        <p className="text-xs text-muted" aria-live="polite">
          {note}
        </p>
      ) : null}
    </div>
  );
  const input = (
    placeholder = "",
    extra: React.ComponentProps<"input"> = {},
  ) => (
    <input
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="field"
      {...extra}
    />
  );

  switch (field) {
    case "line1":
      return wrap(
        "col-span-6",
        local.line1?.[0] ?? "Street address",
        input(local.line1?.[1] ?? "284 Prospect Park West", {
          maxLength: 200,
          autoComplete: "off",
        }),
      );
    case "line2":
      return wrap(
        "col-span-6",
        `${local.line2?.[0] ?? "Apartment, suite, floor"} (optional)`,
        input(local.line2?.[1] ?? "Apt 4B", { maxLength: 200 }),
      );
    case "neighborhood":
      return spec.district
        ? wrap("col-span-6", spec.district.label, input("", { maxLength: 120 }))
        : null;
    case "city":
      return spec.city
        ? wrap(
            "col-span-6 sm:col-span-3",
            spec.city.label,
            input("", { maxLength: 120 }),
          )
        : null;
    case "region":
      if (!spec.region) return null;
      return wrap(
        "col-span-6 sm:col-span-3",
        spec.region.label,
        spec.region.options ? (
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="field"
          >
            <option value=""></option>
            {/* Keep a value that is not in the list (an imported row) visible. */}
            {value && !spec.region.options.some((o) => o.value === value) ? (
              <option value={value}>{value}</option>
            ) : null}
            {spec.region.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ) : (
          input("", { maxLength: 120 })
        ),
      );
    case "postal_code":
      return spec.postal
        ? wrap(
            "col-span-6 sm:col-span-3",
            spec.postal.label,
            input(spec.postal.example ?? "", {
              maxLength: 20,
              autoComplete: "off",
            }),
          )
        : null;
  }
}
