"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ClipboardList,
  Contact,
  Download,
  FileSpreadsheet,
  GripVertical,
  List,
  LockKeyhole,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useI18n } from "@/components/i18n/AppI18nProvider";
import AccessibleDialog from "@/components/ui/AccessibleDialog";
import { supabase } from "@/lib/supabaseClient";
import { managerFormat, managerLocaleTag } from "@/lib/managerLocale";
import {
  buildJuniorDirectory,
  exportCategories,
  exportTable,
  parseTemplates,
  presetKeys,
  reorder,
  sameExport,
  selectedColumns,
  selectPlayers,
  type Dossier,
  type ExportColumn,
  type ExportFormat,
  type ExportTemplate,
  type JuniorDirectory,
  type Scope,
  type Selection,
} from "@/lib/managerJuniorExport";
import { downloadName, juniorFile, saveJuniorFile } from "@/lib/managerJuniorExportFile";
import { loadJuniorSource } from "@/lib/managerJuniorExportSource";
import styles from "./JuniorExport.module.css";

type Props = {
  clubId: string;
  clubName: string;
  seasonId: string;
  seasonName: string;
  academy?: boolean;
  filteredIds: string[];
  disabled: boolean;
  className?: string;
};
type Loaded = { actor: string; data: JuniorDirectory };
const presets = { base: List, family: Contact, fees: Wallet, reminder: ClipboardList };
type Preset = keyof typeof presets;
const labelKey = (key: string) => "manager.export." + key;

export default function JuniorExport(props: Props) {
  const { t, locale } = useI18n();
  const titleId = useId();
  const [state, setState] = useState<Loaded | "loading" | "error" | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function load(signal: AbortSignal, expectedActor?: string) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token || !session.user.id || (expectedActor && expectedActor !== session.user.id))
      throw new Error("Session changed");
    const source = await loadJuniorSource(props, session.access_token, signal);
    return { actor: session.user.id, data: buildJuniorDirectory(source, t, locale) };
  }
  function close() {
    active.current?.abort();
    setState(null);
  }
  async function open() {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setState("loading");
    try {
      const result = await load(controller.signal);
      if (!controller.signal.aborted) setState(result);
    } catch {
      if (!controller.signal.aborted) setState("error");
    }
  }
  return (
    <>
      <button
        type="button"
        className={props.className ?? "btn"}
        disabled={props.disabled}
        onClick={open}
        aria-haspopup="dialog"
      >
        <Download size={15} aria-hidden />
        {t("manager.content.export")}
      </button>
      {state && (
        <AccessibleDialog portal className={styles.dialog} labelledBy={titleId} onClose={close}>
          <header className={styles.header}>
            <span className={styles.logo}>
              <FileSpreadsheet size={23} aria-hidden />
            </span>
            <div>
              <h2 id={titleId}>{t(labelKey("title"))}</h2>
              <div className={styles.hint}>{[props.clubName, props.seasonName].filter(Boolean).join(" · ")}</div>
            </div>
            <button type="button" className={styles.icon} onClick={close} aria-label={t("manager.settings.close")}>
              <X size={20} />
            </button>
          </header>
          {state === "loading" ? (
            <div className={styles.body} role="status">
              {t("common.loading")}
            </div>
          ) : state === "error" ? (
            <div className={styles.body} role="alert">
              {t(labelKey("error"))}{" "}
              <button type="button" onClick={open}>
                {t("manager.refresh")}
              </button>
            </div>
          ) : (
            <ExportForm
              {...props}
              {...state}
              reload={open}
              refresh={async (signal) => (await load(signal, state.actor)).data}
            />
          )}
        </AccessibleDialog>
      )}
    </>
  );
}

function ExportForm({
  actor,
  data,
  clubId,
  clubName,
  seasonName,
  filteredIds,
  academy,
  reload,
  refresh,
}: Props &
  Loaded & {
    reload: () => void;
    refresh: (signal: AbortSignal) => Promise<JuniorDirectory>;
  }) {
  const { t, locale } = useI18n();
  const label = (key: string) => t(labelKey(key));
  const count = (n: number, total: number) => managerFormat(t, labelKey("previewCount"), { n, total });
  const [scope, setScope] = useState<Scope>("filtered");
  const [manual, setManual] = useState(() => new Set(filteredIds));
  const [group, setGroup] = useState("");
  const [dossier, setDossier] = useState<Dossier>("any");
  const [category, setCategory] = useState<ExportColumn["category"]>("profile");
  const [keys, setKeys] = useState(() => presetKeys(data, "base"));
  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [status, setStatus] = useState<"ready" | "confirm" | "preparing" | "error" | "success" | "changed">("ready");
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);
  const selection: Selection = { scope, manual, group, dossier, filtered: new Set(filteredIds) };
  const players = selectPlayers(data, selection);
  const columns = selectedColumns(data, keys, true);
  const sensitive = columns.some((c) => c.avs);
  const preview = players.length && columns.length ? exportTable(data, selection, keys, "preview") : null;
  const current = data.columns.filter((c) => c.category === category);
  const bulk = current.filter((c) => !c.avs).map((c) => c.key);
  const all = bulk.every((k) => keys.includes(k));
  const busy = status === "preparing";
  const confirming = status === "confirm";
  const visiblePresets = (Object.keys(presets) as Preset[]).filter(
    (p) => (p !== "fees" || data.hasSeason) && (p !== "reminder" || data.hasAvs),
  );
  const total = count(players.length, data.rows.length);
  function applyPreset(p: Preset) {
    setKeys(presetKeys(data, p));
    setCategory(
      p === "family"
        ? "parents"
        : p === "fees"
          ? "golf"
          : p === "reminder"
            ? data.columns.find((c) => c.key === "avsStatus")!.category
            : "profile",
    );
    if (p === "reminder") setDossier("avs");
    else if (dossier === "avs" && keys.join() === presetKeys(data, "reminder").join()) setDossier("any");
  }
  async function download() {
    if (!preview || job.current) return;
    if (sensitive && !confirming) {
      setStatus("confirm");
      return;
    }
    const controller = new AbortController();
    job.current = controller;
    setStatus("preparing");
    try {
      const latest = await refresh(controller.signal);
      if (controller.signal.aborted) return;
      if (!sameExport(data, latest, selection, keys)) {
        setStatus("changed");
        return;
      }
      const table = exportTable(latest, selection, keys, "download", confirming);
      const blob = await juniorFile(table, format, t("manager.fields.player"));
      if (controller.signal.aborted) return;
      saveJuniorFile(blob, downloadName(clubName, seasonName, format));
      setStatus("success");
    } catch {
      if (!controller.signal.aborted) setStatus("error");
    } finally {
      job.current = null;
    }
  }
  const dateFormat = new Intl.DateTimeFormat(managerLocaleTag(locale), { timeZone: "UTC", dateStyle: "short" });
  return (
    <>
      <div
        className={styles.body}
        inert={busy || confirming || status === "changed"}
        onChange={() => setStatus("ready")}
        onClick={() => {
          if (status === "success" || status === "error") setStatus("ready");
        }}
      >
        <section>
          <div className={styles.line}>
            <h3>{label("players")}</h3>
            <span className={styles.badge} aria-live="polite">
              {total}
            </span>
          </div>
          <div className={styles.filters}>
            <label>
              {t("manager.fields.player")}
              <select value={scope} onChange={(e) => setScope(e.target.value as Scope)}>
                <option value="filtered">
                  {label("filtered")} · {data.rows.filter((r) => selection.filtered.has(r.id)).length}
                </option>
                <option value="all">
                  {label("all")} · {data.rows.length}
                </option>
                {data.hasSeason && (
                  <option value="registered">
                    {label("registered")} · {data.rows.filter((r) => r.registered).length}
                  </option>
                )}
                <option value="manual">{label("manual")}</option>
              </select>
            </label>
            <label>
              {t("manager.performance.group")}
              <select value={group} onChange={(e) => setGroup(e.target.value)}>
                <option value="">{t("manager.nav.allGroups")}</option>
                {data.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
                <option value="none">{label("noGroup")}</option>
              </select>
            </label>
            <label>
              {label("dossiers")}
              <select value={dossier} onChange={(e) => setDossier(e.target.value as Dossier)}>
                {[
                  "any",
                  "incomplete",
                  ...(data.hasAvs ? ["avs"] : []),
                  "address",
                  ...(data.hasSeason ? ["due"] : []),
                  "parent",
                ].map((d) => (
                  <option key={d} value={d}>
                    {label(d)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {academy && <p className={styles.hint}>{label("activeOnly")}</p>}
          {dossier === "incomplete" && (
            <p className={styles.hint}>{label(data.hasSeason ? "incompleteHelp" : "missingBirth")}</p>
          )}
          {scope === "manual" && (
            <ManualPlayers rows={selectPlayers(data, { ...selection, scope: "all" })} selected={manual} change={setManual} />
          )}
        </section>
        <section>
          <div className={styles.line}>
            <h3>{label("columns")}</h3>
            <span className={styles.hint}>{count(keys.length, data.columns.length)}</span>
          </div>
          <div className={styles.presets}>
            {visiblePresets.map((p) => {
              const Icon = presets[p];
              const chosen =
                JSON.stringify(keys) === JSON.stringify(presetKeys(data, p)) && (p !== "reminder" || dossier === "avs");
              return (
                <button type="button" key={p} aria-pressed={chosen} onClick={() => applyPreset(p)}>
                  <Icon size={15} aria-hidden />
                  {label(p)}
                </button>
              );
            })}
          </div>
          <div className={styles.picker}>
            <div className={styles.categories}>
              {exportCategories.map((cat) => {
                const list = data.columns.filter((c) => c.category === cat);
                return list.length ? (
                  <button type="button" key={cat} aria-pressed={category === cat} onClick={() => setCategory(cat)}>
                    {label(cat)} <span>{list.filter((c) => keys.includes(c.key)).length}</span>
                  </button>
                ) : null;
              })}
            </div>
            <div className={styles.fields}>
              <div className={styles.line}>
                <strong>{label(category)}</strong>
                {bulk.length > 0 && (
                  <button
                    type="button"
                    className={styles.link}
                    onClick={() => setKeys(all ? keys.filter((k) => !bulk.includes(k)) : [...new Set([...keys, ...bulk])])}
                  >
                    {label(all ? "clearSection" : bulk.length < current.length ? "safeSection" : "selectSection")}
                  </button>
                )}
              </div>
              <div className={styles.checks}>
                {current.map((c) => (
                  <label key={c.key} className={styles.check}>
                    <input
                      type="checkbox"
                      checked={keys.includes(c.key)}
                      onChange={(e) => setKeys(e.target.checked ? [...keys, c.key] : keys.filter((k) => k !== c.key))}
                    />
                    {c.title}
                    {c.avs && <LockKeyhole size={15} aria-hidden />}
                  </label>
                ))}
              </div>
            </div>
          </div>
          {(sensitive || current.some((c) => c.avs)) && (
            <p className={styles.warning}>
              <LockKeyhole size={15} aria-hidden />
              {label("sensitive")}
            </p>
          )}
          <ColumnOrder columns={columns} change={setKeys} />
          <Templates
            storageKey={"activitee:junior-export:v1:" + actor + ":" + clubId}
            data={data}
            keys={keys}
            format={format}
            apply={(template) => {
              setFormat(template.format);
              setKeys(template.keys);
            }}
          />
        </section>
        <section>
          <div className={styles.line}>
            <h3>{t("manager.administration.criteria.previewName")}</h3>
            {preview && <span className={styles.hint}>{count(preview.rows.length, players.length)}</span>}
          </div>
          {preview ? (
            <div className={styles.table} tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <th scope="col" key={c.key}>
                        {c.title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row, i) => (
                    <tr key={players[i].id}>
                      {row.map((v, n) => {
                        const date = columns[n].date && v ? new Date(v + "T00:00:00Z") : null;
                        return (
                          <td key={columns[n].key}>
                            {date && Number.isFinite(date.valueOf()) ? dateFormat.format(date) : v === "" ? "—" : v}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p role="status" className={styles.hint}>
              {label(players.length ? "noColumns" : "empty")}
            </p>
          )}
        </section>
      </div>
      <footer className={styles.footer}>
        {confirming ? (
          <div className={styles.warning} role="alert">
            <LockKeyhole size={16} aria-hidden />
            {label("confirm")}
          </div>
        ) : null}
        {status === "changed" || status === "error" ? (
          <div className={styles.warning} role="alert">
            {label(status)}{" "}
            <button className={styles.link} type="button" onClick={reload}>
              {t("manager.refresh")}
            </button>
          </div>
        ) : null}
        {status === "success" && (
          <span className={styles.hint} role="status">
            {label("success")}
          </span>
        )}
        <div className={styles.line}>
          {confirming ? (
            <button type="button" onClick={() => setStatus("ready")}>
              {t("manager.cancel")}
            </button>
          ) : (
            <div className={styles.format} role="group" aria-label={label("format")}>
              {(["xlsx", "csv"] as const).map((f) => (
                <button
                  type="button"
                  key={f}
                  disabled={busy || status === "changed"}
                  aria-pressed={f === format}
                  onClick={() => {
                    setFormat(f);
                    setStatus("ready");
                  }}
                >
                  {f === "xlsx" ? "Excel (.xlsx)" : "CSV"}
                </button>
              ))}
            </div>
          )}
          <button
            key={confirming ? "confirm" : "download"}
            type="button"
            className={styles.download}
            disabled={!preview || busy || status === "changed"}
            onClick={download}
          >
            {sensitive ? <LockKeyhole size={16} aria-hidden /> : <Download size={16} aria-hidden />}
            {label(busy ? "preparing" : confirming ? "confirmButton" : "file")} · {players.length}
          </button>
        </div>
      </footer>
    </>
  );
}

function ManualPlayers({
  rows,
  selected,
  change,
}: {
  rows: JuniorDirectory["rows"];
  selected: Set<string>;
  change: (s: Set<string>) => void;
}) {
  const { t, locale } = useI18n();
  const [search, setSearch] = useState("");
  const results = rows.filter((row) => row.name.toLocaleLowerCase(locale).includes(search.trim().toLocaleLowerCase(locale)));
  function toggle(ids: string[], checked: boolean) {
    const next = new Set(selected);
    ids.forEach((id) => {
      if (checked) next.add(id);
      else next.delete(id);
    });
    change(next);
  }
  return (
    <div className={styles.manual}>
      <div className={styles.line}>
        <input
          type="search"
          value={search}
          placeholder={t("manager.settings.search")}
          aria-label={t("manager.settings.search")}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          type="button"
          className={styles.link}
          disabled={!results.length}
          onClick={() =>
            toggle(
              results.map((r) => r.id),
              true,
            )
          }
        >
          {t(labelKey("selectAll"))} ({results.length})
        </button>
        <button type="button" className={styles.link} onClick={() => change(new Set())}>
          {t(labelKey("none"))}
        </button>
      </div>
      <div className={styles.checks}>
        {results.map((row) => (
          <label className={styles.check} key={row.id}>
            <input type="checkbox" checked={selected.has(row.id)} onChange={(e) => toggle([row.id], e.target.checked)} />
            {row.name || "—"}
          </label>
        ))}
      </div>
    </div>
  );
}

function ColumnOrder({ columns, change }: { columns: ExportColumn[]; change: (keys: string[]) => void }) {
  const { t } = useI18n();
  const move = (from: number, to: number) =>
    change(
      reorder(
        columns.map((c) => c.key),
        from,
        to,
      ),
    );
  const dragged = useRef<number | null>(null);
  return (
    <details className={styles.details}>
      <summary>
        {t(labelKey("order"))} ({columns.length})
      </summary>
      <ol className={styles.order}>
        {columns.map((c, i) => (
          <li
            key={c.key}
            draggable
            onDragStart={(e) => {
              dragged.current = i;
              e.dataTransfer.setData("text/plain", String(i));
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragEnd={() => {
              dragged.current = null;
            }}
            onDragOver={(e) => {
              if (dragged.current !== null) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragged.current !== null) move(dragged.current, i);
              dragged.current = null;
            }}
          >
            <GripVertical size={16} aria-hidden />
            {i + 1}. <span>{c.title}</span>
            <button
              type="button"
              className={styles.icon}
              disabled={!i}
              aria-label={t(labelKey("up")) + " " + c.title}
              onClick={() => move(i, i - 1)}
            >
              <ArrowUp size={15} />
            </button>
            <button
              type="button"
              className={styles.icon}
              disabled={i === columns.length - 1}
              aria-label={t(labelKey("down")) + " " + c.title}
              onClick={() => move(i, i + 1)}
            >
              <ArrowDown size={15} />
            </button>
            <button
              type="button"
              className={styles.icon}
              aria-label={t("manager.content.delete") + " " + c.title}
              onClick={() => change(columns.filter((x) => x.key !== c.key).map((x) => x.key))}
            >
              <X size={15} />
            </button>
          </li>
        ))}
      </ol>
    </details>
  );
}

function Templates({
  storageKey,
  data,
  keys,
  format,
  apply,
}: {
  storageKey: string;
  data: JuniorDirectory;
  keys: string[];
  format: ExportFormat;
  apply: (t: ExportTemplate) => void;
}) {
  const { t } = useI18n();
  const label = (key: string) => t(labelKey(key));
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const [templates, setTemplates] = useState(() => {
    try {
      return parseTemplates(JSON.parse(localStorage.getItem(storageKey) ?? "[]"));
    } catch {
      return [];
    }
  });
  const safeKeys = selectedColumns(data, keys).map((c) => c.key);
  const title = name.trim();
  const exists = templates.some((m) => m.name === title);
  function write(next: ExportTemplate[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setTemplates(next);
      setNotice("");
      return true;
    } catch {
      setNotice("storageError");
      return false;
    }
  }
  function save() {
    if (!title || !safeKeys.length) return;
    if (exists && !window.confirm(managerFormat(t, labelKey("replace"), { name: title }))) return;
    write([...templates.filter((m) => m.name !== title), { name: title, format, keys: safeKeys }]);
  }
  function remove() {
    if (
      window.confirm(managerFormat(t, labelKey("remove"), { name: title })) &&
      write(templates.filter((m) => m.name !== title))
    )
      setName("");
  }
  function load(title: string) {
    const template = templates.find((m) => m.name === title);
    if (!template) return;
    const available = selectedColumns(data, template.keys).map((c) => c.key);
    setName(template.name);
    setNotice(available.length === template.keys.length ? "" : "unavailable");
    apply({ ...template, keys: available });
  }
  return (
    <details className={styles.details}>
      <summary>
        {label("templates")} ({templates.length})
      </summary>
      <p className={styles.hint}>{label("templateHelp")}</p>
      <div className={styles.templateRow}>
        <select
          aria-label={label("chooseTemplate")}
          value=""
          onChange={(e) => load(e.target.value)}
          disabled={!templates.length}
        >
          <option value="" disabled>
            {label("chooseTemplate")}
          </option>
          {templates.map((m) => (
            <option key={m.name} value={m.name}>
              {m.name}
            </option>
          ))}
        </select>
        <input
          type="text"
          maxLength={60}
          aria-label={label("templateName")}
          placeholder={label("templateName")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="button" onClick={save} disabled={!title || !safeKeys.length}>
          {t("manager.save")}
        </button>
        {exists && (
          <button type="button" aria-label={t("manager.content.delete") + " " + title} onClick={remove}>
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {notice && (
        <p className={styles.warning} role="alert">
          {label(notice)}
        </p>
      )}
    </details>
  );
}
