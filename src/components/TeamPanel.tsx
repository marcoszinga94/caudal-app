import { PencilSimpleIcon, UserPlusIcon } from "@phosphor-icons/react";
import { useMemo, useRef, useState } from "react";
import { deserializeAddress } from "@meshsdk/core";

import { downloadCsv, csvFilename } from "../lib/app/csv";
import {
  claimableLovelace,
  formatAda,
  MAX_STREAM_LOVELACE,
  MIN_STREAM_LOVELACE,
  toAda,
  toLovelace,
  type ViewStream,
} from "../lib/app/model";
import {
  MAX_TEAM_SIZE,
  mergeTeam,
  normalizeMembers,
  removeMember,
  teamTotals,
  upsertMember,
  type TeamMember,
} from "../lib/app/team";
import {
  parseTeamCsv,
  teamTemplateCsv,
  teamToCsv,
  type TeamCsvPreview,
  type TeamErrorCode,
} from "../lib/app/team-csv";
import { config } from "../lib/cardano/config";
import { useI18n } from "../i18n/context";
import { teamCopy } from "../i18n/team";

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

const pkhOf = (address: string): string => {
  try {
    return deserializeAddress(address).pubKeyHash ?? "";
  } catch {
    return "";
  }
};

type ImportMode = "merge" | "replace";
type FileError = TeamErrorCode | "read_error";

type MemberDraft = {
  id: string | null;
  name: string;
  account: string;
  address: string;
  amount: string;
  days: string;
};

const emptyDraft = (): MemberDraft => ({
  id: null,
  name: "",
  account: "",
  address: "",
  amount: "600",
  days: "30",
});

export default function TeamPanel(props: {
  members: TeamMember[];
  streams: ViewStream[];
  now: number;
  onChange: (members: TeamMember[]) => void;
  onUse: (member: TeamMember) => void;
}) {
  const { locale } = useI18n();
  const copy = teamCopy[locale];
  const [fileName, setFileName] = useState<string | null>(null);
  const [preview, setPreview] = useState<TeamCsvPreview | null>(null);
  const [readError, setReadError] = useState<FileError | null>(null);
  const [mode, setMode] = useState<ImportMode>("merge");
  const [notice, setNotice] = useState<string | null>(null);
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasted, setPasted] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<MemberDraft>(emptyDraft);
  const [formError, setFormError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const totals = useMemo(() => teamTotals(props.members), [props.members]);
  const members = useMemo(
    () => [...props.members].sort((a, b) => a.name.localeCompare(b.name, locale)),
    [props.members, locale],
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
      setPreview(parseTeamCsv(text, config.network));
    } catch {
      setReadError("read_error");
    }
  };

  const previewPaste = (): void => {
    setNotice(null);
    setReadError(null);
    setFileName(null);
    setPasted(true);
    setPreview(parseTeamCsv(pasteText, config.network));
  };

  const importMembers = (): void => {
    if (!preview || preview.valid.length === 0) return;
    const incoming = normalizeMembers(
      preview.valid.map((row) => ({
        id: "",
        name: row.name,
        address: row.address,
        account: row.account,
        amountLovelace: row.amountLovelace,
        days: row.days,
      })),
    );
    props.onChange(mode === "replace" ? incoming : mergeTeam(props.members, incoming));
    setNotice(copy.imported(incoming.length));
    clearFile();
  };

  const startAdd = (): void => {
    setDraft(emptyDraft());
    setFormError(null);
    setFormOpen(true);
  };

  const startEdit = (member: TeamMember): void => {
    setDraft({
      id: member.id,
      name: member.name,
      account: member.account,
      address: member.address,
      amount: String(toAda(member.amountLovelace)),
      days: String(member.days),
    });
    setFormError(null);
    setFormOpen(true);
  };

  const closeForm = (): void => {
    setFormOpen(false);
    setDraft(emptyDraft());
    setFormError(null);
  };

  const submitForm = (): void => {
    const name = draft.name.trim();
    const address = draft.address.trim();
    if (!name || !address) {
      setFormError(copy.form.required);
      return;
    }
    const expectedPrefix = config.network === "mainnet" ? "addr1" : "addr_test1";
    if (!address.startsWith(expectedPrefix) || !pkhOf(address)) {
      setFormError(copy.form.invalidAddress);
      return;
    }
    const amount = Number(draft.amount.replace(",", "."));
    const amountLovelace = toLovelace(amount);
    if (
      !Number.isFinite(amount) ||
      !Number.isSafeInteger(amountLovelace) ||
      amountLovelace < MIN_STREAM_LOVELACE ||
      amountLovelace > MAX_STREAM_LOVELACE
    ) {
      setFormError(copy.form.invalidAmount);
      return;
    }
    const days = Number(draft.days);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      setFormError(copy.form.invalidDays);
      return;
    }
    props.onChange(
      upsertMember(props.members, {
        id: draft.id ?? undefined,
        name,
        address,
        account: draft.account.trim(),
        amountLovelace,
        days,
      }),
    );
    setNotice(copy.form.saved);
    closeForm();
  };

  const errorText = (code: string): string => copy.errors[code] ?? copy.errors.unknown;

  const streamInfo = (member: TeamMember): { active: number; available: number } => {
    const pkh = pkhOf(member.address);
    const active = props.streams.filter(
      (stream) => stream.status === "active" && stream.recipient === pkh,
    );
    return {
      active: active.length,
      available: active.reduce((total, stream) => total + claimableLovelace(stream, props.now), 0),
    };
  };

  return (
    <section className="neon-frame rounded-2xl p-6" aria-labelledby="team-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h2 id="team-title" className="text-lg font-semibold text-ink">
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
            onClick={() => downloadCsv(csvFilename("team-template"), teamTemplateCsv())}
          >
            {copy.template}
          </button>
          {props.members.length > 0 ? (
            <button
              type="button"
              className={ghostButton}
              onClick={() => downloadCsv(csvFilename("equipo"), teamToCsv(props.members))}
            >
              {copy.export}
            </button>
          ) : null}
          <button type="button" className={primaryButton} onClick={startAdd}>
            <UserPlusIcon size={16} aria-hidden="true" />
            {copy.form.add}
          </button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          id="team-file"
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void chooseFile(file);
          }}
        />
        <label htmlFor="team-file" className={primaryButton}>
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
        {copy.max(MAX_TEAM_SIZE)} · {copy.addressHint}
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

      {formOpen ? (
        <form
          className="mt-4 space-y-3 rounded-xl border border-line bg-surface-2 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            submitForm();
          }}
        >
          <h3 className="text-sm font-semibold text-ink">
            {draft.id ? copy.form.editTitle : copy.form.addTitle}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-faint">{copy.form.name}</span>
              <input
                className={inputClass + " mt-1"}
                value={draft.name}
                onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))}
                placeholder={copy.form.namePlaceholder}
                autoComplete="off"
              />
            </label>
            <label className="block">
              <span className="text-xs text-faint">{copy.form.account}</span>
              <input
                className={inputClass + " mt-1"}
                value={draft.account}
                onChange={(event) => setDraft((prev) => ({ ...prev, account: event.target.value }))}
                placeholder={copy.form.accountPlaceholder}
                autoComplete="off"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs text-faint">{copy.form.address}</span>
            <input
              className={inputClass + " mt-1"}
              value={draft.address}
              onChange={(event) => setDraft((prev) => ({ ...prev, address: event.target.value }))}
              placeholder={copy.form.addressPlaceholder}
              autoComplete="off"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-faint">{copy.form.amount}</span>
              <input
                className={inputClass + " mt-1"}
                value={draft.amount}
                onChange={(event) => setDraft((prev) => ({ ...prev, amount: event.target.value }))}
                inputMode="decimal"
              />
            </label>
            <label className="block">
              <span className="text-xs text-faint">{copy.form.days}</span>
              <input
                className={inputClass + " mt-1"}
                value={draft.days}
                onChange={(event) => setDraft((prev) => ({ ...prev, days: event.target.value }))}
                inputMode="numeric"
              />
            </label>
          </div>
          {formError ? (
            <p className="text-sm text-danger" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton}>
              {copy.form.save}
            </button>
            <button type="button" className={ghostButton} onClick={closeForm}>
              {copy.form.cancel}
            </button>
          </div>
        </form>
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
                onClick={importMembers}
                disabled={preview.valid.length === 0}
              >
                {copy.import(preview.valid.length)}
              </button>
            </div>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-xs">
              <thead className="text-faint">
                <tr>
                  <th className="py-1 pr-3 font-medium">{copy.labels.line}</th>
                  <th className="py-1 pr-3 font-medium">{copy.labels.name}</th>
                  <th className="py-1 pr-3 font-medium">{copy.labels.account}</th>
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
                    <td className="py-1.5 pr-3">{row.account || "—"}</td>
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
          <h3 className="text-sm font-semibold text-ink">{copy.members(props.members.length)}</h3>
          <p className="text-xs text-faint">
            {copy.totalPeriod}: {formatAda(totals.amountLovelace, locale)} {copy.ada} ·{" "}
            {copy.monthly}: {formatAda(totals.monthlyLovelace, locale)} {copy.ada}
          </p>
        </div>

        {members.length === 0 ? (
          <p className="mt-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-muted">
            {copy.empty}
          </p>
        ) : (
          <>
            <div className="mt-2 hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[52rem] text-left text-xs">
                <thead className="text-faint">
                  <tr>
                    <th className="py-1 pr-3 font-medium">{copy.labels.name}</th>
                    <th className="py-1 pr-3 font-medium">{copy.labels.address}</th>
                    <th className="py-1 pr-3 text-right font-medium">{copy.labels.amount}</th>
                    <th className="py-1 pr-3 text-right font-medium">{copy.labels.days}</th>
                    <th className="py-1 pr-3 font-medium">{copy.labels.status}</th>
                    <th className="py-1 pr-3 text-right font-medium">{copy.labels.available}</th>
                    <th className="py-1 text-right font-medium">{copy.labels.actions}</th>
                  </tr>
                </thead>
                <tbody className="text-muted">
                  {members.map((member) => {
                    const info = streamInfo(member);
                    return (
                      <tr key={member.id} className="border-t border-line/60">
                        <td className="py-1.5 pr-3">
                          <p className="font-semibold text-ink">{member.name}</p>
                          {member.account ? (
                            <p className="text-[11px] text-faint">{member.account}</p>
                          ) : null}
                        </td>
                        <td className="py-1.5 pr-3 font-mono text-[11px]">
                          {shortAddress(member.address)}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {formatAda(member.amountLovelace, locale)}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{member.days}</td>
                        <td className="py-1.5 pr-3">
                          {info.active > 0 ? (
                            <span className="text-money">
                              {copy.rowStatus.active} ({info.active})
                            </span>
                          ) : (
                            <span className="text-faint">{copy.rowStatus.idle}</span>
                          )}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {formatAda(info.available, locale)}
                        </td>
                        <td className="py-1.5">
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              className={ghostButton}
                              aria-label={copy.useAria(member.name)}
                              onClick={() => props.onUse(member)}
                            >
                              {copy.use}
                            </button>
                            <button
                              type="button"
                              className={ghostButton}
                              aria-label={copy.editAria(member.name)}
                              onClick={() => startEdit(member)}
                            >
                              <PencilSimpleIcon size={12} aria-hidden="true" />
                              {copy.edit}
                            </button>
                            <button
                              type="button"
                              className={ghostButton}
                              aria-label={copy.removeAria(member.name)}
                              onClick={() => props.onChange(removeMember(props.members, member.id))}
                            >
                              {copy.remove}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <ul className="mt-2 space-y-2 sm:hidden">
              {members.map((member) => {
                const info = streamInfo(member);
                return (
                  <li key={member.id} className="rounded-xl border border-line bg-surface-2 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-ink">{member.name}</p>
                        {member.account ? (
                          <p className="text-[11px] text-faint">{member.account}</p>
                        ) : null}
                      </div>
                      <span
                        className={"text-xs " + (info.active > 0 ? "text-money" : "text-faint")}
                      >
                        {info.active > 0
                          ? `${copy.rowStatus.active} (${info.active})`
                          : copy.rowStatus.idle}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-faint">
                      {shortAddress(member.address)}
                    </p>
                    <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <dt className="text-faint">{copy.labels.amount}</dt>
                        <dd className="text-ink">
                          {formatAda(member.amountLovelace, locale)} {copy.ada}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-faint">{copy.labels.days}</dt>
                        <dd className="text-ink">{member.days}</dd>
                      </div>
                      <div>
                        <dt className="text-faint">{copy.labels.available}</dt>
                        <dd className="text-ink">
                          {formatAda(info.available, locale)} {copy.ada}
                        </dd>
                      </div>
                    </dl>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={ghostButton}
                        aria-label={copy.useAria(member.name)}
                        onClick={() => props.onUse(member)}
                      >
                        {copy.use}
                      </button>
                      <button
                        type="button"
                        className={ghostButton}
                        aria-label={copy.editAria(member.name)}
                        onClick={() => startEdit(member)}
                      >
                        <PencilSimpleIcon size={12} aria-hidden="true" />
                        {copy.edit}
                      </button>
                      <button
                        type="button"
                        className={ghostButton}
                        aria-label={copy.removeAria(member.name)}
                        onClick={() => props.onChange(removeMember(props.members, member.id))}
                      >
                        {copy.remove}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
