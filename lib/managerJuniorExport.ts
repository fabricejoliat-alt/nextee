import { stageLabel, type GolfStage } from "./golfStage.ts";
import { managerFormat, managerLocaleTag, type ManagerTranslate } from "./managerLocale.ts";
import type { AppLocale } from "./i18n/messages.ts";

type Profile = {
  first_name?: string | null;
  last_name?: string | null;
  birth_date?: string | null;
  phone?: string | null;
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
  sex?: string | null;
  handicap?: number | null;
};
type FieldValues = { custom_field_values?: Record<string, unknown> };
type Member = FieldValues & {
  id: string;
  club_id: string;
  user_id: string;
  role: string;
  is_active: boolean;
  profiles?: Profile | null;
  auth_email?: string | null;
  is_performance?: boolean;
  player_consent_status?: string | null;
  golfStage?: GolfStage;
};
type ClubField = {
  id: string;
  club_id: string;
  label: string;
  field_key?: string;
  is_active: boolean;
  applies_to_roles: string[];
  legacy_binding?: string | null;
  field_type: string;
  scope: "permanent" | "season";
  is_sensitive?: boolean;
  visibility?: string;
};
type SeasonRecord = FieldValues & {
  club_member_id: string;
  registration_status: string;
  group_id?: string | null;
  membership_status?: string;
  playing_right_status?: string;
  course_label?: string | null;
};
type Guardian = { player_id: string; guardian_user_id: string; is_primary?: boolean; can_view?: boolean };
export type ExportGroup = { id: string; name: string; club_season_id: string | null; players: { player_user_id: string }[] };
export type ExportSource = {
  clubId: string;
  seasonId: string;
  members: Member[];
  playerFields: ClubField[];
  records: SeasonRecord[];
  groups: ExportGroup[];
  guardians: { all_links: Guardian[]; parents: { user_id: string; profiles?: Profile | null }[] };
  academyActiveIds?: string[];
};
export type Cell = number | string;
type Category = "profile" | "contact" | "parents" | "golf" | "club" | "season";
export type ExportColumn = { key: string; title: string; category: Category; avs?: boolean; date?: boolean };
type ExportRow = {
  id: string;
  name: string;
  groups: string[];
  registered: boolean;
  incomplete: boolean;
  address: boolean;
  parent: boolean;
  due: boolean;
  avs: boolean;
  values: Record<string, Cell>;
};
export type Scope = "filtered" | "all" | "registered" | "manual";
export type Dossier = "any" | "incomplete" | "address" | "parent" | "due" | "avs";
export type Selection = { scope: Scope; filtered: Set<string>; manual: Set<string>; group: string; dossier: Dossier };
export type ExportFormat = "csv" | "xlsx";
export type ExportTemplate = { name: string; keys: string[]; format: ExportFormat };
export type JuniorDirectory = ReturnType<typeof buildJuniorDirectory>;
export type JuniorTable = { columns: ExportColumn[]; rows: Cell[][] };
export const exportCategories: Category[] = ["profile", "contact", "parents", "golf", "club", "season"];
export const exportPresets = {
  base: ["last", "first", "age", "groups", "registration"],
  family: ["last", "first", "name1", "mail1", "phone1", "name2", "mail2", "phone2"],
  fees: ["last", "first", "groups", "registration", "membership", "playingRight"],
  reminder: ["last", "first", "avsStatus", "name1", "mail1", "phone1"],
};
const norm = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const clean = (s?: string | null) => s?.trim() ?? "";
const mail = (s?: string | null) => (/@noemail\.local$/i.test(clean(s)) ? "" : clean(s));
const fullName = (p?: Profile | null) => [clean(p?.last_name), clean(p?.first_name)].filter(Boolean).join(" ");
const avsName = (s: string) =>
  /\b(?:a v s|a h v|n?avs|ahv|oasi|n?avs13|ahv13)\b|(?:avs|ahv)(?:nr|no|num|number)|sozialversicherungsnummer|social security|assurance vieillesse|(?:no|numero|numerod)avs|swiss social insurance/.test(
    norm(s),
  );

function forbidden(s: string) {
  const name = norm(s);
  return (
    /\b(?:p i n|pin|pins|pin\d+|nip|pass|otp|mdp|pwd|token|secret|passcode|login|credentials?|passwd|kennwort|zugangscode|codice di accesso|api key)\b/.test(
      name,
    ) ||
    /pincode|codepin|password|passwort|mot(?:s)?depasse|golfpin|pinswiss|accesscode|codedacces/.test(
      name.replaceAll(" ", ""),
    )
  );
}

function exportable(field: ClubField, source: ExportSource) {
  return (
    field.club_id === source.clubId &&
    field.is_active &&
    !field.is_sensitive &&
    field.visibility !== "restricted" &&
    !field.legacy_binding &&
    field.applies_to_roles.includes("player") &&
    !forbidden(field.field_type) &&
    (field.scope === "permanent" || (field.scope === "season" && !!source.seasonId)) &&
    !!clean(field.label) &&
    !forbidden(field.label) &&
    !forbidden(field.field_key ?? "")
  );
}
function valueOf(v: unknown, t: ManagerTranslate): Cell {
  if (Array.isArray(v))
    return v
      .map((item) => valueOf(item, t))
      .filter((x) => x !== "")
      .join(", ");
  if (typeof v === "boolean") return t(v ? "manager.content.yes" : "manager.content.no");
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return typeof v === "string" ? v.trim() : "";
}
function age(d: string, today: Date): Cell {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return "";
  const [year, month, day] = d.split("-").map(Number);
  const a =
    today.getFullYear() -
    year -
    Number(today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day));
  return a >= 0 ? a : "";
}

// Both preview and download use this allow-list. No raw profile, login or legacy AVS column is copied.
export function buildJuniorDirectory(source: ExportSource, t: ManagerTranslate, locale: AppLocale, today = new Date()) {
  const label = (key: string) => t("manager.export." + key);
  const translate = (v: string | undefined, keys: Record<string, string>) => (v && Object.hasOwn(keys, v) ? t(keys[v]) : "");
  const names = new Set<string>();
  const columns: ExportColumn[] = [];
  function add(category: Category, key: string, title: string, attrs: Partial<ExportColumn> = {}) {
    let unique = title;
    let i = 2;
    while (names.has(unique.toLowerCase())) unique = title + " (" + i++ + ")";
    names.add(unique.toLowerCase());
    columns.push({ key, category, title: unique, ...attrs });
  }
  const members = source.members.filter((m) => m.club_id === source.clubId && m.is_active === true);
  const academy = source.academyActiveIds && new Set(source.academyActiveIds);
  const players = members.filter((m) => m.role === "player" && (!academy || academy.has(m.user_id)));
  const parents = new Map(members.filter((m) => m.role === "parent").map((m) => [m.user_id, m]));
  const inactiveParents = new Set(
    source.members
      .filter((m) => m.club_id === source.clubId && m.role === "parent" && m.is_active === false && !parents.has(m.user_id))
      .map((m) => m.user_id),
  );
  const fallback = new Map(source.guardians.parents.map((p) => [p.user_id, p.profiles]));
  const links = new Map<string, string[]>();
  for (const link of [...source.guardians.all_links].sort(
    (a, b) => Number(!!b.is_primary) - Number(!!a.is_primary) || a.guardian_user_id.localeCompare(b.guardian_user_id),
  )) {
    if (link.can_view === false || inactiveParents.has(link.guardian_user_id)) continue;
    const ids = links.get(link.player_id) ?? [];
    if (!ids.includes(link.guardian_user_id)) ids.push(link.guardian_user_id);
    links.set(link.player_id, ids);
  }
  const slots = Math.max(2, ...players.map((p) => links.get(p.user_id)?.length ?? 0));
  const records = new Map((source.seasonId ? source.records : []).map((r) => [r.club_member_id, r]));
  const groups = source.groups.filter((g) =>
    source.seasonId ? g.club_season_id === source.seasonId : !g.club_season_id || !!academy,
  );
  const groupsByPlayer = new Map<string, Set<string>>();
  for (const g of groups)
    for (const p of g.players) {
      const set = groupsByPlayer.get(p.player_user_id) ?? new Set<string>();
      set.add(g.id);
      groupsByPlayer.set(p.player_user_id, set);
    }
  add("profile", "last", t("manager.profile.lastName"));
  add("profile", "first", t("manager.profile.firstName"));
  add("profile", "birth", t("manager.profile.birthDate"), { date: true });
  add("profile", "age", t("manager.administration.age"));
  add("profile", "sex", t("manager.profile.sex"));
  add("profile", "consent", t("manager.administration.consent"));
  for (const key of ["email", "phone", "address", "postal_code", "city"])
    add("contact", key, t("manager.junior.import.column." + key));
  for (let n = 1; n <= slots; n++) {
    for (const [k, key] of [
      ["name", "parentName"],
      ["mail", "parentMail"],
      ["phone", "parentPhone"],
    ])
      add("parents", k + n, managerFormat(t, "manager.export." + key, { n }));
  }
  add("golf", "groups", t("manager.performance.group"));
  add("golf", "handicap", t("manager.settings.volume.handicap"));
  add("golf", "level", t("manager.settings.volume.level"));
  add("golf", "performance", t("manager.junior.edit.performanceMode"));
  if (source.seasonId) {
    add("golf", "course", label("course"));
    add("golf", "registration", t("manager.content.registration"));
    add("golf", "membership", label("membership"));
    add("golf", "playingRight", label("playingRight"));
  }
  const custom = source.playerFields
    .filter((f) => exportable(f, source))
    .map((field) => {
      const namedAvs = avsName(field.label) || avsName(field.field_key ?? "");
      // A renamed field may still contain Swiss insurance numbers. Require confirmation
      // for the entire column, without treating it as the club's AVS status field.
      const avs =
        namedAvs ||
        players.some((m) => {
          const value = (field.scope === "season" ? records.get(m.id) : m)?.custom_field_values?.[field.id];
          return /^756\d{10}$/.test(String(value ?? "").replace(/[.\s-]/g, ""));
        });
      return { field, key: "field:" + field.scope + ":" + field.id, avs, namedAvs };
    });
  const avs =
    custom.find((c) => c.avs && c.field.scope === "permanent" && norm(c.field.label) === "numero avs") ??
    custom.find((c) => c.namedAvs && c.field.scope === "permanent") ??
    custom.find((c) => c.namedAvs);
  if (avs) add(avs.field.scope === "season" ? "season" : "club", "avsStatus", label("avsStatus"));
  for (const { field, key, avs } of custom)
    add(field.scope === "season" ? "season" : "club", key, field.label.trim(), {
      avs,
      date: !avs && field.field_type === "date",
    });
  const payment = {
    pending: "manager.export.pending",
    paid: "manager.export.paid",
    waived: "manager.export.waived",
    overdue: "manager.performance.overdue",
    not_applicable: "manager.export.not_applicable",
  };
  const seen = new Set<string>();
  const rows: ExportRow[] = [];
  for (const m of players) {
    if (seen.has(m.user_id)) continue;
    seen.add(m.user_id);
    const p = m.profiles ?? {},
      r = records.get(m.id),
      parentIds = links.get(m.user_id) ?? [];
    const ids = groupsByPlayer.get(m.user_id) ?? new Set<string>();
    const assigned = groups.filter((g) => ids.has(g.id) || g.id === r?.group_id);
    const v: Record<string, Cell> = {
      last: clean(p.last_name),
      first: clean(p.first_name),
      birth: clean(p.birth_date),
      age: age(clean(p.birth_date), today),
      sex: translate(norm(p.sex ?? ""), {
        m: "manager.profile.male",
        homme: "manager.profile.male",
        male: "manager.profile.male",
        f: "manager.profile.female",
        femme: "manager.profile.female",
        female: "manager.profile.female",
        autre: "manager.profile.other",
        other: "manager.profile.other",
      }),
      consent: translate(m.player_consent_status ?? "pending", {
        granted: "manager.administration.consent.granted",
        pending: "manager.administration.consent.pending",
        refused: "manager.content.declined",
        adult: "manager.administration.consent.adult",
      }),
      email: mail(m.auth_email),
      phone: clean(p.phone),
      address: clean(p.address),
      postal_code: clean(p.postal_code),
      city: clean(p.city),
      groups: assigned.map((g) => g.name).join(", "),
      level: stageLabel(m.golfStage, locale),
      handicap: p.handicap ?? "",
      performance: valueOf(m.is_performance, t),
      course: clean(r?.course_label),
      registration: translate(r?.registration_status, {
        active: "manager.content.registered",
        draft: "manager.content.draft",
        waitlist: "manager.export.waitlist",
        cancelled: "manager.export.cancelled",
        completed: "manager.content.completed",
      }),
      membership: translate(r?.membership_status, payment),
      playingRight: translate(r?.playing_right_status, payment),
    };
    parentIds.forEach((id, index) => {
      const parent = parents.get(id);
      v["name" + (index + 1)] = fullName(parent?.profiles ?? fallback.get(id));
      v["mail" + (index + 1)] = mail(parent?.auth_email);
      v["phone" + (index + 1)] = clean(parent?.profiles?.phone);
    });
    for (const { key, field, avs: isAvs } of custom) {
      const item = field.scope === "season" ? r : m;
      const value = valueOf(item?.custom_field_values?.[field.id], t);
      v[key] = isAvs ? String(value) : value;
    }
    const missing = !!avs && v[avs.key] === "";
    if (avs) v.avsStatus = label(missing ? "absent" : "present");
    rows.push({
      id: m.user_id,
      name: fullName(p),
      groups: assigned.map((g) => g.id),
      registered: r?.registration_status === "active",
      incomplete: !v.birth || Boolean(source.seasonId && !r),
      parent: !parentIds.length,
      address: !v.address || !v.postal_code || !v.city,
      due: r?.membership_status === "pending" || r?.membership_status === "overdue",
      avs: missing,
      values: v,
    });
  }
  const sorter = new Intl.Collator(managerLocaleTag(locale), { sensitivity: "base" });
  rows.sort((a, b) => sorter.compare(a.name, b.name) || a.id.localeCompare(b.id));
  return { columns, rows, groups, hasAvs: !!avs, hasSeason: !!source.seasonId, slots };
}

export function selectPlayers(data: JuniorDirectory, s: Selection) {
  return data.rows.filter(
    (row) =>
      (s.scope === "filtered"
        ? s.filtered.has(row.id)
        : s.scope === "registered"
          ? row.registered
          : s.scope === "manual"
            ? s.manual.has(row.id)
            : s.scope === "all") &&
      (!s.group || (s.group === "none" ? !row.groups.length : row.groups.includes(s.group))) &&
      (s.dossier === "any" || row[s.dossier] === true),
  );
}

export function selectedColumns(data: JuniorDirectory, keys: string[], allowAvs = false) {
  const available = new Map(data.columns.filter((c) => allowAvs || !c.avs).map((c) => [c.key, c]));
  return [...new Set(keys)].flatMap((k) => (available.has(k) ? [available.get(k)!] : []));
}

export function exportTable(
  data: JuniorDirectory,
  s: Selection,
  keys: string[],
  mode: "preview" | "download",
  confirmed = false,
): JuniorTable {
  const columns = selectedColumns(data, keys, true);
  if (!columns.length || columns.length !== keys.length) throw new Error("Invalid selection");
  if (mode === "download" && !confirmed && columns.some((c) => c.avs)) throw new Error("Confirmation required");
  const chosen = selectPlayers(data, s);
  if (!chosen.length) throw new Error("Empty selection");
  const rows = (mode === "preview" ? chosen.slice(0, 3) : chosen).map((r) =>
    columns.map((c) => {
      const v = r.values[c.key] ?? "";
      return c.avs && mode === "preview" && v !== "" ? "•••.••••.••••.••" : v;
    }),
  );
  return { columns, rows };
}

// Keep references to seasonal fields across seasons. Resolve each column against
// the current club's non-sensitive allow-list every time a template is applied.
export function parseTemplates(raw: unknown): ExportTemplate[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((row) => {
    if (
      typeof row?.name !== "string" ||
      !row.name.trim() ||
      !Array.isArray(row.keys) ||
      !["xlsx", "csv"].includes(row.format)
    )
      return [];
    const keys = Array.from(new Set<string>(row.keys.filter((key: unknown) => typeof key === "string")));
    return keys.length ? [{ name: row.name.trim().slice(0, 60), format: row.format, keys }] : [];
  });
}

export function presetKeys(data: JuniorDirectory, preset: keyof typeof exportPresets) {
  const keys =
    preset === "family"
      ? ["last", "first", ...data.columns.filter((c) => c.category === "parents").map((c) => c.key)]
      : exportPresets[preset];
  return selectedColumns(data, keys).map((c) => c.key);
}

export function sameExport(before: JuniorDirectory, after: JuniorDirectory, s: Selection, keys: string[]) {
  const columns = selectedColumns(after, keys, true);
  if (columns.length !== keys.length || JSON.stringify(columns) !== JSON.stringify(selectedColumns(before, keys, true)))
    return false;
  const a = selectPlayers(before, s),
    b = selectPlayers(after, s);
  return (
    a.length === b.length && a.every((row, i) => row.id === b[i].id && keys.every((k) => row.values[k] === b[i].values[k]))
  );
}

export function reorder(keys: string[], from: number, to: number) {
  if (from < 0 || to < 0 || from >= keys.length || to >= keys.length || from === to) return keys;
  const copy = [...keys];
  copy.splice(to, 0, copy.splice(from, 1)[0]);
  return copy;
}
