"use client";

import { useSelection } from "./useSelection";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { envelopeFonts } from "@/components/fonts";
import {
  ArrowUpIcon,
  CheckIcon,
  NoteIcon,
  PencilIcon,
  PlusIcon,
  PrinterIcon,
  SearchIcon,
  SlidersIcon,
  TagIcon,
  TrashIcon,
  UploadIcon,
} from "@/components/icons";
import Logo from "@/components/Logo";
import { formatOneLine } from "@/lib/address/format";
import { countryName } from "@/lib/address/rules";
import {
  CARD_FILTERS,
  PAGE_SIZE,
  PRINT_KEY,
  MESSAGE_PRINT_KEY,
  SORTS,
  filtersToQuery,
  type CardFilter,
  type Filters,
  type Person,
  type Settings,
  type SortKey,
  type Summary,
} from "@/lib/people";
import { type Recipient } from "@/lib/messages";
import MessageDialog from "./MessageDialog";
import { projectPath } from "@/lib/projects";
import ProjectNavigation, { type ProjectChoice } from "./ProjectNavigation";
import { senderName } from "@/lib/invites/address";
import InviteDialog from "./InviteDialog";
import GroupsDialog from "./GroupsDialog";
import ImportDialog from "./ImportDialog";
import PersonDialog from "./PersonDialog";
import SettingsDialog from "./SettingsDialog";
import {
  addToGroup,
  deletePeople,
  markPrinted,
  markSent,
  markSigned,
  messageRecipients,
  selectAllIds,
  type Result,
} from "./actions";

type Dialog =
  | { kind: "person"; person: Person | null }
  | { kind: "message"; people: Recipient[] }
  | { kind: "invite"; person?: Person }
  | { kind: "groups" }
  | { kind: "settings" }
  | { kind: "import" };

const flag = (country: string) =>
  String.fromCodePoint(
    ...[...country].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65),
  );

// The wide-screen columns, shared by the header and the rows so they line up.
const COLUMNS =
  "md:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.25fr)_6rem_6.25rem_5.75rem_auto] lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.5fr)_8rem_6.25rem_16rem_auto]";

/** Independent milestones for each year. */
type Step = "printed" | "signed" | "sent";

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

export default function AddressBook({
  email,
  selectionKey,
  project,
  projects,
  summary,
  people,
  total,
  filters,
  settings,
}: {
  email: string | null;
  selectionKey: string;
  project?: string;
  projects: ProjectChoice[];
  summary: Summary;
  people: Person[];
  total: number;
  filters: Filters;
  settings: Settings;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selected, setSelected] = useSelection(selectionKey);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState("");
  // A plain remark, where `notice` is something that went wrong.
  const [info, setInfo] = useState("");
  const [q, setQ] = useState(filters.q);
  const [rows, setOptimisticStep] = useOptimistic(
    people,
    (state, change: { ids: Set<string>; step: Step; done: boolean }) =>
      state.map((p) =>
        change.ids.has(p.id) ? { ...p, [change.step]: change.done } : p,
      ),
  );

  // What the toolbar shows while a navigation is on its way, so a select does
  // not snap back to its old value, and two quick changes both stick.
  const [view, setView] = useOptimistic(filters);
  const latest = useRef(filters);
  useEffect(() => {
    if (!isPending) latest.current = filters;
  }, [filters, isPending]);

  function go(patch: Partial<Filters>) {
    const next = { ...latest.current, page: 1, ...patch };
    latest.current = next;
    startTransition(() => {
      setView(next);
      router.replace(`/people${filtersToQuery(next, project)}`, {
        scroll: false,
      });
    });
  }

  // Search as you type, a beat after the last keystroke.
  useEffect(() => {
    if (q.trim() === latest.current.q) return;
    const timer = setTimeout(() => go({ q: q.trim() }), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const season = summary.season;
  // This year, last year, and back to the first year with a card in it.
  const firstYear = Math.min(summary.current - 1, season, ...summary.seasons);
  const years = Array.from(
    { length: summary.current - firstYear + 1 },
    (_, i) => summary.current - i,
  );

  const groupNames = new Map(summary.groups.map((g) => [g.id, g.name]));
  const filtering = Boolean(
    filters.q ||
    filters.country ||
    filters.group ||
    filters.missingAddress ||
    filters.message ||
    filters.card,
  );
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const first = (filters.page - 1) * PAGE_SIZE + 1;
  const onPage = rows.filter((p) => selected.has(p.id)).length;
  const pageChecked = rows.length > 0 && onPage === rows.length;
  function togglePage() {
    setSelected((current) => {
      for (const row of rows)
        if (pageChecked) current.delete(row.id);
        else current.add(row.id);
      return current;
    });
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  /** Runs a server action, shows its error, and reports whether it worked. */
  async function run(action: Promise<Result<unknown>>): Promise<boolean> {
    setNotice("");
    setInfo("");
    const result = await action;
    if (!result.ok) setNotice(result.error);
    return result.ok;
  }

  // "Select all" means everyone who matches the filters, on every page.
  function selectAll() {
    startTransition(async () => {
      setNotice("");
      setInfo("");
      const result = await selectAllIds(filters, project);
      if (!result.ok) return setNotice(result.error);
      setSelected((current) => new Set([...current, ...result.data]));
    });
  }

  // Shortcuts add to the selection across all pages of the filtered list.
  function selectMatching(card: "to-print" | "not-sent" | "messages") {
    startTransition(async () => {
      setNotice("");
      setInfo("");
      const result = await selectAllIds(
        card === "messages"
          ? { ...filters, message: "ready" }
          : { ...filters, card },
        project,
      );
      if (!result.ok) return setNotice(result.error);
      setSelected((current) => new Set([...current, ...result.data]));
      if (result.data.length === 0) {
        if (card === "messages")
          return setInfo(
            `Nobody in this list has a message for ${season} yet.`,
          );
        setInfo(
          `Everyone ${filtering ? "who matches " : ""}already has a ${season} ${card === "to-print" ? "envelope printed or a card sent" : "card"}.`,
        );
      }
    });
  }

  function setStep(ids: Set<string>, step: Step, done: boolean) {
    startTransition(async () => {
      setOptimisticStep({ ids, step, done });
      const mark =
        step === "printed"
          ? markPrinted
          : step === "signed"
            ? markSigned
            : markSent;
      await run(mark([...ids], done, season, project));
    });
  }

  function removeSelected() {
    const count = plural(selected.size, "person", "people");
    if (!window.confirm(`Remove ${count} from your address book?`)) return;
    startTransition(async () => {
      if (await run(deletePeople([...selected], project)))
        setSelected(new Set());
    });
  }

  function compose(ids: string[]) {
    setNotice("");
    setInfo("");
    startTransition(async () => {
      const result = await messageRecipients(ids, season, project);
      if (!result.ok) return setNotice(result.error);
      if (!result.data.length)
        return setNotice("These people are no longer in the address book.");
      setDialog({ kind: "message", people: result.data });
    });
  }

  function print(messages = false, ids = [...selected]) {
    sessionStorage.setItem(
      messages ? MESSAGE_PRINT_KEY : PRINT_KEY,
      JSON.stringify({ ids, year: season }),
    );
    const params = new URLSearchParams();
    if (project) params.set("project", project);
    if (messages) params.set("job", "messages");
    router.push("/print" + (params.size ? "?" + params : ""));
  }

  function openPerson(person: Person | null) {
    setDialog({ kind: "person", person });
  }

  return (
    <>
      <header className="flex h-16 items-center justify-between gap-4">
        <Link href={projectPath(project)} aria-label="Address book home">
          <Logo compact />
        </Link>
        <form
          action="/auth/signout"
          method="post"
          className="flex items-center gap-4 text-sm text-muted"
        >
          {email ? (
            <span className="hidden truncate sm:block">{email}</span>
          ) : null}
          <button
            type="button"
            onClick={() => setDialog({ kind: "import" })}
            className="inline-flex items-center gap-1.5 rounded-md font-medium transition-colors hover:text-ink"
          >
            <UploadIcon size={16} className="hidden sm:block" />
            Import
          </button>
          <button
            type="button"
            onClick={() => setDialog({ kind: "settings" })}
            className="inline-flex items-center gap-1.5 rounded-md font-medium transition-colors hover:text-ink"
          >
            <SlidersIcon size={16} className="hidden sm:block" />
            Settings
          </button>
          <button
            type="submit"
            className="rounded-md font-medium transition-colors hover:text-ink"
          >
            Sign out
          </button>
        </form>
      </header>
      <ProjectNavigation project={project} projects={projects} />

      <section
        aria-label="This season"
        className="mt-4 grid gap-4 sm:grid-cols-[1fr_1.5fr_1fr]"
      >
        <Stat label="People">
          <p className="font-display text-5xl font-semibold tracking-tight">
            {summary.people.toLocaleString("en")}
          </p>
        </Stat>
        <Stat
          label={
            <label className="flex items-center gap-2">
              Cards sent in
              <select
                aria-label="Year"
                disabled={isPending}
                value={view.year || summary.current}
                onChange={(e) => {
                  const year = Number(e.target.value);
                  go({ year: year === summary.current ? 0 : year });
                }}
                className="-my-1 h-7 rounded-md border border-line bg-surface px-1.5 font-semibold text-ink"
              >
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </label>
          }
        >
          <div className="flex items-end justify-between gap-4">
            <p className="font-display text-5xl font-semibold tracking-tight">
              {summary.sent.toLocaleString("en")}
              <span className="ml-2 font-sans text-base font-normal tracking-normal text-muted">
                of {summary.people.toLocaleString("en")}
                {summary.printed > 0
                  ? ` · ${summary.printed.toLocaleString("en")} printed`
                  : ""}
                {` · ${summary.signed} signed`}
              </span>
            </p>
            <div
              role="progressbar"
              aria-label="Cards sent"
              aria-valuemin={0}
              aria-valuemax={summary.people}
              aria-valuenow={summary.sent}
              className="mb-2.5 h-2 w-32 overflow-hidden rounded-full bg-line"
            >
              <div
                className={`h-full rounded-full transition-[width] ${
                  summary.people > 0 && summary.sent >= summary.people
                    ? "bg-gold"
                    : "bg-blue"
                }`}
                style={{
                  width: `${summary.people ? Math.min(100, (summary.sent / summary.people) * 100) : 0}%`,
                }}
              />
            </div>
          </div>
        </Stat>
        <Stat label="Countries">
          <p className="font-display text-5xl font-semibold tracking-tight">
            {summary.countries.length}
            <span className="ml-3 text-2xl tracking-normal" aria-hidden>
              {summary.countries
                .slice(0, 4)
                .map((c) => flag(c.country))
                .join(" ")}
            </span>
          </p>
        </Stat>
      </section>

      <section className="mt-8">
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-56 flex-1">
            <span className="sr-only">Search people and addresses</span>
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              placeholder="Search names, streets, cities"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="field pl-10"
            />
          </label>
          <select
            aria-label="Country"
            value={view.country}
            onChange={(e) => go({ country: e.target.value })}
            className="field w-auto"
          >
            <option value="">All countries</option>
            {summary.countries.map((c) => (
              <option key={c.country} value={c.country}>
                {countryName(c.country)} ({c.count})
              </option>
            ))}
          </select>
          <select
            aria-label="Group"
            value={view.group}
            onChange={(e) =>
              e.target.value === "manage"
                ? setDialog({ kind: "groups" })
                : go({ group: e.target.value })
            }
            className="field w-auto"
          >
            <option value="">All groups</option>
            {summary.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.count})
              </option>
            ))}
            <option value="manage">Edit groups…</option>
          </select>
          <select
            aria-label="Address status"
            value={view.missingAddress ? "missing" : ""}
            onChange={(e) =>
              go({ missingAddress: e.target.value === "missing" })
            }
            className="field w-auto"
          >
            <option value="">All addresses</option>
            <option value="missing">Missing address</option>
          </select>
          <select
            aria-label="Card status"
            value={view.card}
            onChange={(e) => go({ card: e.target.value as CardFilter })}
            className="field w-auto"
          >
            <option value="">Any card status</option>
            {Object.entries(CARD_FILTERS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Message status"
            value={view.message}
            onChange={(e) =>
              go({ message: e.target.value as Filters["message"] })
            }
            className="field w-auto"
          >
            <option value="">All messages</option>
            <option value="ready">With message ({summary.messages})</option>
            <option value="missing">
              No message ({summary.people - summary.messages})
            </option>
          </select>
          <select
            aria-label="Sort"
            value={view.sort}
            onChange={(e) => go({ sort: e.target.value as SortKey })}
            className="field w-auto"
          >
            {Object.entries(SORTS).map(([key, sort]) => (
              <option key={key} value={key}>
                {sort.label}
              </option>
            ))}
          </select>
          {!project ? (
            <button
              type="button"
              onClick={() => setDialog({ kind: "invite" })}
              className="btn btn-quiet"
            >
              Collect an address
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => openPerson(null)}
            className="btn btn-primary"
          >
            <PlusIcon />
            Add person
          </button>
        </div>

        {notice ? (
          <p
            role="alert"
            className="mt-4 rounded-field border border-bad/30 bg-bad/6 px-4 py-2.5 text-sm text-bad"
          >
            {notice}
          </p>
        ) : null}

        {info ? (
          <p
            role="status"
            className="mt-4 rounded-field border border-line bg-gold-soft/60 px-4 py-2.5 text-sm"
          >
            {info}
          </p>
        ) : null}

        {summary.people === 0 ? (
          <EmptyBook
            onAdd={() => openPerson(null)}
            onImport={() => setDialog({ kind: "import" })}
          />
        ) : (
          <div
            className={`mt-4 overflow-hidden rounded-card border border-line bg-surface transition-opacity ${isPending ? "opacity-60" : ""}`}
            aria-busy={isPending}
          >
            <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-gold-soft/45 px-4 py-2 text-sm">
              <input
                type="checkbox"
                aria-label="Select everyone on this page"
                checked={pageChecked}
                ref={(el) => {
                  if (el) el.indeterminate = onPage > 0 && !pageChecked;
                }}
                disabled={total === 0}
                onChange={togglePage}
                className="size-4 accent-(--blue)"
              />
              <span className="text-muted">
                {total === 0
                  ? "Nobody matches"
                  : `${first.toLocaleString("en")}–${Math.min(total, first + rows.length - 1).toLocaleString("en")} of ${plural(total, "person", "people")}`}
              </span>
              {total > 0 && (!pageChecked || total > rows.length) ? (
                <button
                  type="button"
                  onClick={selectAll}
                  className="font-semibold text-blue underline-offset-4 hover:underline"
                >
                  Select all {total.toLocaleString("en")}
                </button>
              ) : null}
              {total > 0 &&
              (filters.card === "" || filters.card === "not-sent") ? (
                <button
                  type="button"
                  title={`Everyone with no ${season} envelope printed and no ${season} card sent`}
                  onClick={() => selectMatching("to-print")}
                  className="font-semibold text-blue underline-offset-4 hover:underline"
                >
                  Select not printed
                </button>
              ) : null}
              {total > 0 && filters.card !== "sent" ? (
                <button
                  type="button"
                  onClick={() => selectMatching("not-sent")}
                  className="font-semibold text-blue underline-offset-4 hover:underline"
                >
                  Select not sent
                </button>
              ) : null}
              {total > 0 && filters.message !== "missing" ? (
                <button
                  type="button"
                  onClick={() => selectMatching("messages")}
                  title={`Select everyone in this list with a saved ${season} message`}
                  className="font-semibold text-blue underline-offset-4 hover:underline"
                >
                  Select with messages
                  {!filtering ? ` (${summary.messages})` : ""}
                </button>
              ) : null}
              {filtering ? (
                <button
                  type="button"
                  onClick={() => {
                    setQ("");
                    go({
                      q: "",
                      country: "",
                      group: "",
                      missingAddress: false,
                      message: "",
                      card: "",
                    });
                  }}
                  className="ml-auto text-muted underline-offset-4 hover:text-ink hover:underline"
                >
                  Clear filters
                </button>
              ) : null}
            </div>

            <div role="table" aria-label="People">
              {rows.length ? (
                <div role="rowgroup" className="hidden md:block">
                  <div
                    role="row"
                    className={`grid items-center gap-x-3 border-b border-line bg-bg px-4 py-1 text-sm font-semibold text-muted ${COLUMNS}`}
                  >
                    <div role="columnheader" className="w-4">
                      <span className="sr-only">Select</span>
                    </div>
                    <SortHeader
                      label="Name"
                      asc="name"
                      desc="name-desc"
                      sort={view.sort}
                      onSort={(sort) => go({ sort })}
                    />
                    <SortHeader
                      label="Address"
                      by="city"
                      asc="city"
                      desc="city-desc"
                      sort={view.sort}
                      onSort={(sort) => go({ sort })}
                    />
                    <SortHeader
                      label="Country"
                      asc="country"
                      desc="country-desc"
                      sort={view.sort}
                      onSort={(sort) => go({ sort })}
                    />
                    <div role="columnheader">Message</div>
                    <div role="columnheader" className="justify-self-end">
                      {season} card
                    </div>
                    <div role="columnheader" className="w-9">
                      <span className="sr-only">Edit</span>
                    </div>
                  </div>
                </div>
              ) : null}
              <div role="rowgroup">
                {rows.map((person) => (
                  <div
                    role="row"
                    key={person.id}
                    className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-line px-4 py-3 last:border-b-0 ${COLUMNS} ${selected.has(person.id) ? "bg-blue-soft/50" : ""}`}
                  >
                    <div role="cell" className="flex">
                      <input
                        type="checkbox"
                        aria-label={`Select ${person.name}`}
                        checked={selected.has(person.id)}
                        onChange={() => toggle(person.id)}
                        className="size-4 accent-(--blue)"
                      />
                    </div>
                    <div role="cell" className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openPerson(person)}
                        className="block max-w-full truncate text-left font-semibold underline-offset-4 hover:underline"
                      >
                        {person.name}
                      </button>
                      {person.signer && (
                        <p className="text-xs text-muted break-words">
                          Signer · {person.signer}
                        </p>
                      )}
                      {person.groupIds.length ? (
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {person.groupIds.map((id) =>
                            groupNames.has(id) ? (
                              <span
                                key={id}
                                className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold"
                              >
                                {groupNames.get(id)}
                              </span>
                            ) : null,
                          )}
                        </div>
                      ) : null}
                    </div>
                    <div
                      role="cell"
                      className="col-span-2 col-start-2 row-start-2 mt-1 min-w-0 text-sm leading-snug md:col-span-1 md:col-start-3 md:row-start-1 md:mt-0"
                    >
                      <p>{formatOneLine(person) || "No address yet"}</p>
                      {person.notes ? <Note text={person.notes} /> : null}
                    </div>
                    {/* Its own column on a wide screen, its own line on a phone.
                        The widths are fixed so the columns line up row to row. */}
                    <p
                      role="cell"
                      title={countryName(person.country)}
                      className="col-span-2 col-start-2 row-start-3 min-w-0 truncate text-sm text-muted md:col-span-1 md:col-start-4 md:row-start-1"
                    >
                      <span aria-hidden>{flag(person.country)} </span>
                      {countryName(person.country)}
                    </p>
                    <div
                      role="cell"
                      className="col-start-2 row-start-4 mt-1.5 md:col-start-5 md:row-start-1 md:mt-0"
                    >
                      <button
                        type="button"
                        disabled={isPending}
                        aria-label={`${person.message.trim() ? "Edit" : "Write"} message for ${person.name}`}
                        onClick={() => compose([person.id])}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-colors ${person.message.trim() ? "bg-blue-soft text-blue hover:bg-blue/15" : "text-muted hover:bg-line/60 hover:text-ink"}`}
                      >
                        {person.message.trim() ? (
                          <CheckIcon size={14} />
                        ) : (
                          <PencilIcon size={14} />
                        )}
                        <span className="hidden md:inline">
                          {person.message.trim() ? "Ready" : "Write"}
                        </span>
                        <span className="md:hidden">
                          {person.message.trim()
                            ? "Message ready"
                            : "Write message"}
                        </span>
                      </button>
                    </div>
                    {/* Side by side on a wide screen, one over the other on a
                        narrow one, where the name needs the room. */}
                    <div
                      role="cell"
                      className="col-start-3 row-start-1 flex flex-col items-stretch gap-1 justify-self-end md:col-start-6 lg:flex-row lg:items-center lg:gap-1.5"
                    >
                      <StepToggle
                        label="Printed"
                        hint={`the ${season} envelope for ${person.name} as printed`}
                        done={person.printed}
                        onChange={(done) =>
                          setStep(new Set([person.id]), "printed", done)
                        }
                        className={
                          person.printed
                            ? "border-blue/40 bg-blue-soft text-blue"
                            : ""
                        }
                      />
                      <StepToggle
                        label="Signed"
                        hint={`the ${season} card for ${person.name} as signed`}
                        done={person.signed}
                        onChange={(done) =>
                          setStep(new Set([person.id]), "signed", done)
                        }
                        className={
                          person.signed
                            ? "border-blue/40 bg-blue-soft text-blue"
                            : ""
                        }
                      />
                      <StepToggle
                        label="Sent"
                        hint={`the ${season} card for ${person.name} as sent`}
                        done={person.sent}
                        onChange={(done) =>
                          setStep(new Set([person.id]), "sent", done)
                        }
                        className={
                          person.sent ? "border-blue bg-blue text-white" : ""
                        }
                      />
                    </div>
                    <div role="cell" className="hidden md:block">
                      <button
                        type="button"
                        aria-label={`Edit ${person.name}`}
                        onClick={() => openPerson(person)}
                        className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-line/60 hover:text-ink"
                      >
                        <PencilIcon size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {total === 0 ? (
              <p className="px-4 py-14 text-center text-muted">
                Nobody in your address book matches that.
              </p>
            ) : null}
          </div>
        )}

        {pages > 1 ? (
          <Pagination filters={filters} pages={pages} project={project} />
        ) : null}
      </section>

      {selected.size > 0 ? (
        <div className="fixed inset-x-0 bottom-5 z-20 flex justify-center px-4">
          <div className="flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl border border-line bg-ink p-2 text-sm text-white shadow-paper sm:gap-2 sm:px-4 sm:py-2.5">
            <button
              type="button"
              onClick={() => print()}
              className="btn h-9 bg-white text-ink hover:bg-gold-soft max-sm:flex-1 max-sm:px-2 max-sm:text-sm"
            >
              <PrinterIcon size={16} className="max-[370px]:hidden" />
              Print envelopes
            </button>
            <button
              type="button"
              onClick={() => print(true)}
              className="btn h-9 bg-white text-ink hover:bg-gold-soft max-sm:flex-1 max-sm:px-2 max-sm:text-sm"
            >
              <PrinterIcon size={16} className="max-[370px]:hidden" />
              Print messages
            </button>
            <div aria-hidden className="basis-full sm:hidden" />
            <span className="px-1 font-semibold sm:order-first">
              {selected.size.toLocaleString("en")} selected{" "}
              {selected.size > onPage && `· ${selected.size - onPage} off page`}
            </span>
            <BarButton onClick={() => compose([...selected])}>
              <PencilIcon size={16} />
              Compose
            </BarButton>
            <MarkMenu
              onPick={(step, done) => setStep(new Set(selected), step, done)}
            />
            <GroupMenu
              groups={summary.groups}
              onPick={(group) =>
                startTransition(async () => {
                  await run(addToGroup([...selected], group, project));
                })
              }
            />
            <BarButton onClick={removeSelected}>
              <TrashIcon size={16} />
              Remove
            </BarButton>
            <button
              type="button"
              className="h-9 rounded-field px-2 font-medium hover:bg-white/12"
              onClick={() => setSelected(new Set())}
            >
              Clear
            </button>
          </div>
        </div>
      ) : null}

      {dialog?.kind === "message" ? (
        <div className={envelopeFonts}>
          <MessageDialog
            people={dialog.people}
            project={project}
            season={season}
            onPrint={(ids) => {
              setDialog(null);
              print(true, ids);
            }}
            onClose={() => setDialog(null)}
          />
        </div>
      ) : null}
      {dialog?.kind === "person" ? (
        <div className={envelopeFonts}>
          <PersonDialog
            key={dialog.person?.id ?? "new"}
            person={dialog.person}
            signers={summary.signers}
            onDeleted={(id) =>
              setSelected((current) => {
                current.delete(id);
                return current;
              })
            }
            project={project}
            onInvite={
              !project && dialog.person
                ? (person) => setDialog({ kind: "invite", person })
                : undefined
            }
            groups={summary.groups}
            settings={settings}
            season={season}
            defaultCountry={lastCountry() ?? settings.from_country}
            onClose={() => setDialog(null)}
          />
        </div>
      ) : null}
      {dialog?.kind === "invite" ? (
        <InviteDialog
          kind="address"
          recipient={dialog.person}
          defaultCountry={
            dialog.person?.country ?? lastCountry() ?? settings.from_country
          }
          defaultSender={senderName(settings.return_address)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "groups" ? (
        <GroupsDialog
          project={project}
          groups={summary.groups}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "import" ? (
        <ImportDialog
          project={project}
          defaultCountry={settings.from_country}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "settings" ? (
        <div className={envelopeFonts}>
          <SettingsDialog
            project={project}
            settings={settings}
            onClose={() => setDialog(null)}
          />
        </div>
      ) : null}
    </>
  );
}

function lastCountry(): string | null {
  try {
    return localStorage.getItem("whogetsacard:country");
  } catch {
    return null;
  }
}

function Stat({
  label,
  children,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-card border border-line bg-surface px-6 py-5">
      <div className="text-sm font-medium text-muted">{label}</div>
      <div className="mt-2">{children}</div>
    </div>
  );
}

/** One step of a card, ticked or not: an empty ring until it is done. */
function StepToggle({
  label,
  hint,
  done,
  onChange,
  className,
}: {
  label: string;
  /** What ticking it marks, for the tooltip: "the 2026 card for Ana as sent". */
  hint: string;
  done: boolean;
  onChange: (done: boolean) => void;
  /** The colours of the ticked state. */
  className: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={done}
      title={done ? `Marked ${hint}. Click to undo.` : `Mark ${hint}`}
      onClick={() => onChange(!done)}
      className={`inline-flex h-7 items-center gap-1 rounded-full border pr-2.5 pl-2 text-xs font-semibold transition-colors lg:h-8 ${
        done
          ? className
          : "border-line text-muted hover:border-muted hover:text-ink"
      }`}
    >
      {done ? (
        <CheckIcon size={14} />
      ) : (
        <span
          aria-hidden
          className="m-0.5 size-2.5 rounded-full border-[1.5px] border-current opacity-60"
        />
      )}
      {label}
    </button>
  );
}

/** A person's note: one line until it is clicked, then all of it. */
function Note({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      aria-expanded={open}
      title={open ? undefined : text}
      onClick={() => setOpen(!open)}
      className="mt-1 flex w-fit max-w-full items-start gap-1.5 rounded-md text-left text-muted transition-colors hover:text-ink"
    >
      <NoteIcon size={14} className="mt-[3px] shrink-0 text-gold" />
      <span className="sr-only">Note: </span>
      <span
        className={
          open ? "min-w-0 wrap-anywhere whitespace-pre-line" : "truncate"
        }
      >
        {text}
      </span>
    </button>
  );
}

/** A column header that sorts by its column, and flips the order when it already does. */
function SortHeader({
  label,
  by,
  asc,
  desc,
  sort,
  onSort,
}: {
  label: string;
  /** What the column sorts by, when the label does not say. */
  by?: string;
  asc: SortKey;
  desc: SortKey;
  sort: SortKey;
  onSort: (sort: SortKey) => void;
}) {
  const direction =
    sort === asc ? "ascending" : sort === desc ? "descending" : "none";
  const active = direction !== "none";
  return (
    <div role="columnheader" aria-sort={direction} className="min-w-0">
      <button
        type="button"
        title={`Sort by ${by ?? label.toLowerCase()}`}
        onClick={() => onSort(sort === asc ? desc : asc)}
        className={`group -mx-1.5 inline-flex h-8 max-w-full items-center gap-1 rounded-md px-1.5 font-semibold transition-colors hover:text-ink ${active ? "text-ink" : ""}`}
      >
        <span className="truncate">{label}</span>
        {by ? <span className="sr-only">, by {by}</span> : null}
        <ArrowUpIcon
          size={14}
          className={`shrink-0 transition ${direction === "descending" ? "rotate-180" : ""} ${active ? "" : "opacity-0 group-hover:opacity-50 group-focus-visible:opacity-50"}`}
        />
      </button>
    </div>
  );
}

function BarButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-9 items-center gap-1.5 rounded-field px-1.5 font-medium text-white/85 sm:px-3 transition-colors hover:bg-white/12 hover:text-white"
    >
      {children}
    </button>
  );
}

const MARKS: { label: string; step: Step; done: boolean }[] = [
  { label: "Printed", step: "printed", done: true },
  { label: "Not printed", step: "printed", done: false },
  { label: "Signed", step: "signed", done: true },
  { label: "Not signed", step: "signed", done: false },
  { label: "Sent", step: "sent", done: true },
  { label: "Not sent", step: "sent", done: false },
];

function MarkMenu({ onPick }: { onPick: (step: Step, done: boolean) => void }) {
  return (
    <details className="relative">
      <summary className="inline-flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-field px-1.5 font-medium text-white/85 sm:px-3 transition-colors hover:bg-white/12 hover:text-white [&::-webkit-details-marker]:hidden">
        <CheckIcon size={16} />
        Mark as
      </summary>
      <div className="absolute bottom-full left-1/2 mb-2 w-44 -translate-x-1/2 rounded-card border border-line bg-surface p-2 text-ink shadow-paper">
        {MARKS.map((mark) => (
          <button
            key={mark.label}
            type="button"
            onClick={(e) => {
              e.currentTarget.closest("details")?.removeAttribute("open");
              onPick(mark.step, mark.done);
            }}
            className={`block w-full rounded-md px-3 py-2 text-left hover:bg-blue-soft ${mark.done ? "font-medium" : "text-muted"}`}
          >
            {mark.label}
          </button>
        ))}
      </div>
    </details>
  );
}

function GroupMenu({
  groups,
  onPick,
}: {
  groups: Summary["groups"];
  onPick: (group: { id: string } | { name: string }) => void;
}) {
  const [name, setName] = useState("");
  return (
    <details className="relative">
      <summary className="inline-flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-field px-1.5 font-medium text-white/85 sm:px-3 transition-colors hover:bg-white/12 hover:text-white [&::-webkit-details-marker]:hidden">
        <TagIcon size={16} />
        Add to group
      </summary>
      <div className="absolute bottom-full left-1/2 mb-2 w-56 -translate-x-1/2 rounded-card border border-line bg-surface p-2 text-ink shadow-paper">
        {groups.map((group) => (
          <button
            key={group.id}
            type="button"
            onClick={(e) => {
              e.currentTarget.closest("details")?.removeAttribute("open");
              onPick({ id: group.id });
            }}
            className="block w-full truncate rounded-md px-3 py-2 text-left hover:bg-blue-soft"
          >
            {group.name}
          </button>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            e.currentTarget.closest("details")?.removeAttribute("open");
            onPick({ name });
            setName("");
          }}
          className="mt-1 flex gap-1.5"
        >
          <input
            aria-label="New group name"
            placeholder="New group"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="field h-9 text-sm"
          />
          <button type="submit" className="btn btn-primary h-9 px-3">
            Add
          </button>
        </form>
      </div>
    </details>
  );
}

function Pagination({
  filters,
  pages,
  project,
}: {
  filters: Filters;
  pages: number;
  project?: string;
}) {
  const href = (page: number) =>
    `/people${filtersToQuery({ ...filters, page }, project)}`;
  const { page } = filters;
  // Always the first and last page, plus the two around the current one.
  const shown = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((p) => p >= 1 && p <= pages)
    .sort((a, b) => a - b);
  const link =
    "grid h-10 min-w-10 place-items-center rounded-field border border-line bg-surface px-3 text-sm font-medium transition-colors hover:border-muted";

  return (
    <nav
      aria-label="Pages"
      className="mt-5 flex flex-wrap items-center justify-center gap-2"
    >
      {page > 1 ? (
        <Link href={href(page - 1)} scroll={false} className={link}>
          Previous
        </Link>
      ) : null}
      {shown.map((p, i) => (
        <span key={p} className="flex items-center gap-2">
          {i > 0 && p - shown[i - 1] > 1 ? (
            <span className="text-muted" aria-hidden>
              …
            </span>
          ) : null}
          {p === page ? (
            <span
              aria-current="page"
              className="grid h-10 min-w-10 place-items-center rounded-field bg-ink px-3 text-sm font-semibold text-white"
            >
              {p}
            </span>
          ) : (
            <Link href={href(p)} scroll={false} className={link}>
              {p}
            </Link>
          )}
        </span>
      ))}
      {page < pages ? (
        <Link href={href(page + 1)} scroll={false} className={link}>
          Next
        </Link>
      ) : null}
    </nav>
  );
}

function EmptyBook({
  onAdd,
  onImport,
}: {
  onAdd: () => void;
  onImport: () => void;
}) {
  return (
    <div className="mt-4 rounded-card border border-dashed border-muted/40 px-6 py-16 text-center">
      <p className="font-display text-3xl font-semibold tracking-tight">
        Who gets a card this year?
      </p>
      <p className="mx-auto mt-3 max-w-md leading-relaxed text-muted">
        Add the first person and their address. Type a street and pick a match,
        or a Brazilian CEP, and the rest fills itself in.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={onAdd} className="btn btn-primary">
          <PlusIcon />
          Add the first person
        </button>
        <button type="button" onClick={onImport} className="btn btn-quiet">
          <UploadIcon />
          Import from Excel
        </button>
      </div>
    </div>
  );
}
