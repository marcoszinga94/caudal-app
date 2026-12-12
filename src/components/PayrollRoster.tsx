import { useMemo, useRef, useState } from "react";

import { downloadCsv, csvFilename } from "../lib/app/csv";
import { formatAda } from "../lib/app/model";
import {
  MAX_ROSTER_SIZE,
  mergeEmployees,
  normalizeEmployees,
  removeEmployee,
  rosterTotals,
  type Employee,
} from "../lib/app/roster";
import {
  parseRosterCsv,
  rosterTemplateCsv,
  rosterToCsv,
  type RosterCsvPreview,
  type RosterErrorCode,
} from "../lib/app/roster-csv";
import { config } from "../lib/cardano/config";
import { useI18n } from "../i18n/context";
import { rosterCopy } from "../i18n/roster";

const primaryButton =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-money px-3 py-2 text-sm font-semibold text-void transition duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-void disabled:cursor-not-allowed disabled:opacity-40";

const ghostButton =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-muted transition hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40";

const inputClass =
  "min-h-9 w-full rounded-lg border border-line bg-surface px-2 py-1 text-xs text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

const shortAddress = (address: string): string =>
  address.length > 22 ? `${address.slice(0, 10)}…${address.slice(-6)}` : address;

const readText = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("read_error"));
    reader.readAsText(file);
  });

type ImportMode = "merge" | "replace";
type FileError = RosterErrorCode | "read_error";

export default function PayrollRoster(props: {
  employees: Employee[];
  onChange: (employees: Employee[]) => void;
}) {
  const { locale } = useI18n();
  const copy = rosterCopy[locale];
  const [fileName, setFileName] = useState<string | null>(null);
  const [preview, setPreview] = useState<RosterCsvPreview | null>(null);
  const [readError, setReadError] = useState<FileError | null>(null);
  const [mode, setMode] = useState<ImportMode>("merge");
  const [notice, setNotice] = useState<string | null>(null);
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasted, setPasted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const totals = useMemo(() => rosterTotals(props.employees), [props.employees]);
  const employees = useMemo(
    () => [...props.employees].sort((a, b) => a.name.localeCompare(b.name, locale)),
    [props.employees, locale],
  );
  const fileError = readError ?? preview?.errors[0] ?? null;

  const clearFile = (): void => {
    setPreview(null);
    setReadError(null);
    setFileName(null);
    setPasted(false);
    setShowPaste(false);
    setPasteText("");
    if (inputRef.current) inputRef.current.value = "";
  };

  const chooseFile = async (file: File): Promise<void> => {
    setNotice(null);
    setReadError(null);
    setPreview(null);
    setPasted(false);
    setShowPaste(false);
    setFileName(file.name);
    try {
      const text = await readText(file);
      setPreview(parseRosterCsv(text, config.network));
    } catch {
      setReadError("read_error");
    }
  };

  const previewPaste = (): void => {
    setNotice(null);
    setReadError(null);
    setFileName(null);
    setPasted(true);
    setPreview(parseRosterCsv(pasteText, config.network));
  };

  const importEmployees = (): void => {
    if (!preview || preview.valid.length === 0) return;
    const incoming = normalizeEmployees(
      preview.valid.map((row) => ({
        id: "",
        name: row.name,
        address: row.address,
        amountLovelace: row.amountLovelace,
        days: row.days,
      })),
    );
    props.onChange(mode === "replace" ? incoming : mergeEmployees(props.employees, incoming));
    setNotice(copy.imported(incoming.length));
    clearFile();
  };

  const errorText = (code: string): string => copy.errors[code] ?? copy.errors.unknown;

  return (
    <section className="neon-frame rounded-2xl p-6" aria-labelledby="roster-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <h2 id="roster-title" className="text-lg font-semibold text-ink">
            {copy.title}
          </h2>
          <p className="mt-1 text-sm text-muted text-pretty">{copy.body}</p>
          <p className="mt-2 inline-flex rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-accent">
            {copy.noPayments}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={ghostButton}
            onClick={() => downloadCsv(csvFilename("roster-template"), rosterTemplateCsv())}
          >
            {copy.template}
          </button>
          {props.employees.length > 0 ? (
            <button
              type="button"
              className={ghostButton}
              onClick={() => downloadCsv(csvFilename("nomina"), rosterToCsv(props.employees))}
            >
              {copy.export}
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          id="roster-file"
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void chooseFile(file);
          }}
        />
        <label htmlFor="roster-file" className={primaryButton}>
          {copy.chooseFile}
        </label>
        <button
          type="button"
          className={ghostButton}
          onClick={() => {
            setShowPaste((value) => !value);
            setReadError(null);
          }}
        >
          {copy.paste}
        </button>
        <p className="text-xs text-faint">
          {fileName ? copy.fileName(fileName) : pasted ? copy.pastedData : copy.fileHint}
        </p>
      </div>
      <p className="mt-1 text-xs text-faint">
        {copy.max(MAX_ROSTER_SIZE)} · {copy.addressHint}
      </p>

      {showPaste ? (
        <div className="mt-3 rounded-xl border border-line bg-surface-2 p-3">
          <p className="text-xs text-faint">{copy.pasteHint}</p>
          <textarea
            className={
              inputClass + " mt-2 min-h-32 resize-y font-mono text-xs leading-relaxed [tab-size:4]"
            }
            value={pasteText}
            onChange={(event) => setPasteText(event.target.value)}
            placeholder={copy.pastePlaceholder}
            aria-label={copy.paste}
            spellCheck={false}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className={primaryButton}
              onClick={previewPaste}
              disabled={pasteText.trim().length === 0}
            >
              {copy.pastePreview}
            </button>
            <button
              type="button"
              className={ghostButton}
              onClick={() => {
                setShowPaste(false);
                setPasteText("");
              }}
            >
              {copy.cancelPaste}
            </button>
          </div>
        </div>
      ) : null}

      {notice ? (
        <p
          className="mt-3 inline-flex rounded-full border border-money/30 bg-money/10 px-3 py-1 text-xs font-semibold text-money"
          role="status"
          aria-live="polite"
        >
          {notice}
        </p>
      ) : null}

      {fileError ? (
        <p
          className="mt-3 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
          role="alert"
        >
          {errorText(fileError)}
        </p>
      ) : null}

      {preview && preview.rows.length > 0 ? (
        <div className="mt-5 rounded-xl border border-line bg-surface-2 p-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">{copy.previewTitle}</h3>
              <p className="mt-1 text-xs text-muted">
                {copy.summary(
                  preview.valid.length,
                  formatAda(preview.totalLovelace, locale),
                  formatAda(preview.monthlyLovelace, locale),
                )}
              </p>
              {preview.headerless ? (
                <p className="mt-1 text-xs text-warn">{copy.headerless}</p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs text-faint">
                <span className="mr-1">{copy.importMode}</span>
                <select
                  className={inputClass + " inline-block w-auto"}
                  value={mode}
                  onChange={(event) => setMode(event.target.value as ImportMode)}
                >
                  <option value="merge">{copy.merge}</option>
                  <option value="replace">{copy.replace}</option>
                </select>
              </label>
              <button
                type="button"
                className={primaryButton}
                onClick={importEmployees}
                disabled={preview.valid.length === 0}
              >
                {copy.import(preview.valid.length)}
              </button>
            </div>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-xs">
              <thead className="text-faint">
                <tr>
                  <th className="py-1 pr-3 font-medium">{copy.labels.line}</th>
                  <th className="py-1 pr-3 font-medium">{copy.labels.name}</th>
                  <th className="py-1 pr-3 font-medium">{copy.labels.address}</th>
                  <th className="py-1 pr-3 text-right font-medium">{copy.labels.amount}</th>
                  <th className="py-1 pr-3 text-right font-medium">{copy.labels.days}</th>
                  <th className="py-1 font-medium">{copy.labels.status}</th>
                </tr>
              </thead>
              <tbody className="text-muted">
                {preview.rows.map((row) => (
                  <tr
                    key={row.line}
                    className={"border-t border-line/60 " + (row.valid ? "" : "text-danger")}
                  >
                    <td className="py-1.5 pr-3 tabular-nums text-faint">{row.line}</td>
                    <td className="py-1.5 pr-3">{row.name || "—"}</td>
                    <td className="py-1.5 pr-3 font-mono text-[11px]">
                      {row.address ? shortAddress(row.address) : "—"}
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">
                      {formatAda(row.amountLovelace, locale)}
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{row.days}</td>
                    <td className="py-1.5">
                      {row.valid ? (
                        copy.rowStatus.valid
                      ) : (
                        <span title={row.errors.map(errorText).join(" · ")}>
                          {copy.rowStatus.invalid}: {row.errors.map(errorText).join(" · ")}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="mt-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink">
            {copy.employees(props.employees.length)}
          </h3>
          <p className="text-xs text-faint">
            {copy.totalPeriod}: {formatAda(totals.amountLovelace, locale)} {copy.ada} ·{" "}
            {copy.monthly}: {formatAda(totals.monthlyLovelace, locale)} {copy.ada}
          </p>
        </div>

        {employees.length === 0 ? (
          <p className="mt-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-muted">
            {copy.empty}
          </p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[38rem] text-left text-xs">
              <thead className="text-faint">
                <tr>
                  <th className="py-1 pr-3 font-medium">{copy.labels.name}</th>
                  <th className="py-1 pr-3 font-medium">{copy.labels.address}</th>
                  <th className="py-1 pr-3 text-right font-medium">{copy.labels.amount}</th>
                  <th className="py-1 pr-3 text-right font-medium">{copy.labels.days}</th>
                  <th className="py-1 text-right font-medium">{copy.labels.actions}</th>
                </tr>
              </thead>
              <tbody className="text-muted">
                {employees.map((employee) => (
                  <tr key={employee.id} className="border-t border-line/60">
                    <td className="py-1.5 pr-3 font-semibold text-ink">{employee.name}</td>
                    <td className="py-1.5 pr-3 font-mono text-[11px]">
                      {shortAddress(employee.address)}
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">
                      {formatAda(employee.amountLovelace, locale)}
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{employee.days}</td>
                    <td className="py-1.5 text-right">
                      <button
                        type="button"
                        className={ghostButton}
                        aria-label={copy.removeAria(employee.name)}
                        onClick={() => props.onChange(removeEmployee(props.employees, employee.id))}
                      >
                        {copy.remove}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
