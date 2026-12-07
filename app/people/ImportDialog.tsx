"use client";

import { useRef, useState } from "react";
import { DownloadIcon, UploadIcon } from "@/components/icons";
import Modal from "@/components/Modal";
import { formatOneLine } from "@/lib/address/format";
import { countryName } from "@/lib/address/rules";
import { hasHeader, parseSheet, type ParsedImport } from "@/lib/import";
import { importPeople } from "./actions";

const TEMPLATE = "/whogetsacard-template.xlsx";
/** Must not be more than the batch size `importPeople` accepts. */
const BATCH = 500;
const SHOWN = 5;

type Step =
  | { kind: "pick"; error?: string }
  | { kind: "reading"; file: string }
  | { kind: "ready"; file: string; parsed: ParsedImport }
  | { kind: "importing"; file: string; parsed: ParsedImport; sent: number }
  | { kind: "done"; added: number; skipped: number; error?: string };

const people = (n: number) =>
  `${n.toLocaleString("en")} ${n === 1 ? "person" : "people"}`;

/** Reads an .xlsx file and returns the first sheet that is an address list. */
async function readFile(
  file: File,
  defaultCountry: string,
): Promise<ParsedImport> {
  const { default: readExcelFile } = await import("read-excel-file/browser");
  const sheets = await readExcelFile(file);
  const sheet = sheets.find(({ data }) => hasHeader(data)) ?? sheets[0];
  return parseSheet(sheet?.data ?? [], defaultCountry);
}

function readError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code === "XLS_FILE_NOT_SUPPORTED") {
    return "That is an old .xls file. Open it in Excel, save it as .xlsx, and choose it again.";
  }
  return "That file did not open as an Excel spreadsheet. It has to be an .xlsx file.";
}

export default function ImportDialog({
  defaultCountry,
  project,
  onClose,
}: {
  project?: string;
  /** The country a row gets when its Country cell is empty. */
  defaultCountry: string;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>({ kind: "pick" });
  const input = useRef<HTMLInputElement>(null);

  async function choose(file: File | undefined) {
    if (!file) return;
    setStep({ kind: "reading", file: file.name });
    try {
      const parsed = await readFile(file, defaultCountry);
      if (!parsed.foundHeader) {
        return setStep({
          kind: "pick",
          error:
            "No column headers found. The first row needs a Name column and the address columns, like the template.",
        });
      }
      if (parsed.people.length === 0 && parsed.problems.length === 0) {
        return setStep({
          kind: "pick",
          error:
            "That file has the columns but nobody in them yet. Add one person per row on the first sheet.",
        });
      }
      setStep({ kind: "ready", file: file.name, parsed });
    } catch (error) {
      setStep({ kind: "pick", error: readError(error) });
    }
  }

  async function run(file: string, parsed: ParsedImport) {
    let added = 0;
    let skipped = 0;
    for (let from = 0; from < parsed.people.length; from += BATCH) {
      setStep({ kind: "importing", file, parsed, sent: from });
      const batch = parsed.people.slice(from, from + BATCH);
      const result = await importPeople(batch, project);
      if (!result.ok) {
        return setStep({ kind: "done", added, skipped, error: result.error });
      }
      added += result.data.added;
      skipped += result.data.skipped;
    }
    setStep({ kind: "done", added, skipped });
  }

  return (
    <Modal title="Import from Excel" onClose={onClose} className="max-w-xl">
      {step.kind === "done" ? (
        <div>
          <p className="text-lg font-semibold">
            {step.added > 0
              ? `Added ${people(step.added)}.`
              : "Nobody new to add."}
          </p>
          {step.skipped > 0 ? (
            <p className="mt-1 leading-relaxed text-muted">
              Skipped {people(step.skipped)} already in your address book.
            </p>
          ) : null}
          {step.error ? (
            <p className="mt-3 text-sm text-bad" role="alert">
              It stopped there: {step.error}
            </p>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="btn btn-primary mt-6"
          >
            Done
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 leading-relaxed text-muted">
            <li>Download the template and open it in Excel or Numbers.</li>
            <li>
              Fill in one person per row. A row with no country counts as{" "}
              {countryName(defaultCountry)}, the country you mail from.
            </li>
            <li>Save it as .xlsx and choose it here.</li>
          </ol>
          <p className="-mt-2 text-sm leading-relaxed text-muted">
            A spreadsheet you already keep works too, as long as its first row
            names the columns: Name, Address, City, State, ZIP, Country.
          </p>

          <div className="flex flex-wrap gap-3">
            <a href={TEMPLATE} download className="btn btn-quiet">
              <DownloadIcon />
              Download the template
            </a>
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={step.kind === "reading" || step.kind === "importing"}
              className={`btn ${step.kind === "pick" ? "btn-primary" : "btn-quiet"}`}
            >
              <UploadIcon />
              {step.kind === "pick" ? "Choose a file" : "Choose another file"}
            </button>
            <input
              ref={input}
              type="file"
              aria-label="Excel file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              onChange={(e) => {
                choose(e.target.files?.[0]);
                // So choosing the same file again, after fixing it, reads it again.
                e.target.value = "";
              }}
            />
          </div>

          {step.kind === "pick" && step.error ? (
            <p className="text-sm leading-relaxed text-bad" role="alert">
              {step.error}
            </p>
          ) : null}
          {step.kind === "reading" ? (
            <p className="text-sm text-muted">Reading {step.file}…</p>
          ) : null}

          {step.kind === "ready" || step.kind === "importing" ? (
            <Preview parsed={step.parsed} file={step.file} />
          ) : null}

          {step.kind === "ready" || step.kind === "importing" ? (
            <div className="-mx-6 -mb-6 flex flex-wrap items-center gap-3 border-t border-line bg-bg px-6 py-4">
              <button
                type="button"
                disabled={
                  step.kind === "importing" || step.parsed.people.length === 0
                }
                onClick={() => run(step.file, step.parsed)}
                className="btn btn-primary"
              >
                {step.kind === "importing"
                  ? `Importing… ${step.sent.toLocaleString("en")} of ${step.parsed.people.length.toLocaleString("en")}`
                  : `Import ${people(step.parsed.people.length)}`}
              </button>
              <button type="button" onClick={onClose} className="btn btn-quiet">
                Cancel
              </button>
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

function Preview({ parsed, file }: { parsed: ParsedImport; file: string }) {
  const { people: rows, problems, repeats } = parsed;
  return (
    <div className="flex flex-col gap-3">
      <p className="font-semibold">
        {rows.length > 0
          ? `${people(rows.length)} in ${file}`
          : `Nobody to import in ${file}`}
      </p>
      {rows.length > 0 ? (
        <ul className="overflow-hidden rounded-card border border-line bg-surface text-sm">
          {rows.slice(0, SHOWN).map((person) => (
            <li
              key={person.row}
              className="border-b border-line px-4 py-2.5 last:border-b-0"
            >
              <span className="font-semibold">{person.name}</span>
              <span className="block text-muted">
                {[formatOneLine(person), countryName(person.country)]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </li>
          ))}
          {rows.length > SHOWN ? (
            <li className="px-4 py-2.5 text-muted">
              and {(rows.length - SHOWN).toLocaleString("en")} more
            </li>
          ) : null}
        </ul>
      ) : null}
      {repeats > 0 ? (
        <p className="text-sm text-muted">
          {repeats === 1
            ? "1 row repeats an earlier one and is left out."
            : `${repeats.toLocaleString("en")} rows repeat earlier ones and are left out.`}
        </p>
      ) : null}
      {problems.length > 0 ? (
        <div className="rounded-card border border-bad/30 bg-bad/6 px-4 py-3 text-sm text-bad">
          <p className="font-semibold">
            {problems.length === 1
              ? "1 row is left out:"
              : `${problems.length.toLocaleString("en")} rows are left out:`}
          </p>
          <ul className="mt-1.5 flex flex-col gap-1 leading-relaxed">
            {problems.slice(0, SHOWN).map((problem) => (
              <li key={problem.row}>
                Row {problem.row}: {problem.message}
              </li>
            ))}
            {problems.length > SHOWN ? (
              <li>and {(problems.length - SHOWN).toLocaleString("en")} more</li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
