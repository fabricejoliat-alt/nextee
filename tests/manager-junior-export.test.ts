import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { messages, type AppLocale } from "../lib/i18n/messages.ts";
import { managerExportEntries } from "../lib/i18n/managerExportMessages.ts";
import {
  buildJuniorDirectory,
  exportTable,
  selectedColumns,
  selectPlayers,
  sameExport,
  parseTemplates,
  presetKeys,
  reorder,
  type ExportSource,
  type JuniorTable,
  type Selection,
} from "../lib/managerJuniorExport.ts";
import { loadJuniorSource } from "../lib/managerJuniorExportSource.ts";
import { juniorCsv, juniorExcel, downloadName, juniorFile } from "../lib/managerJuniorExportFile.ts";
import { managerDatabase, managerFixture, managerRequest, loadManagerModule } from "./helpers/managerRouteHarness.ts";

const avs = "field:permanent:avs";
const selection: Selection = {
  scope: "all",
  group: "",
  dossier: "any",
  filtered: new Set(["b", "hidden"]),
  manual: new Set(["a", "outside"]),
};
function fixture(): ExportSource {
  const m = { role: "player", is_active: true, club_id: "A" };
  const field = {
    club_id: "A",
    scope: "permanent" as const,
    field_type: "short_text",
    is_active: true,
    applies_to_roles: ["player"],
  };
  const profiles = { first_name: "Sara", last_name: "Bêta", birth_date: "2015-07-08", avs_no: "NEVER-LEGACY" };
  return {
    clubId: "A",
    seasonId: "now",
    members: [
      {
        ...m,
        id: "ma",
        user_id: "a",
        profiles: {
          first_name: "Zoé",
          last_name: "Alpha",
          birth_date: "2014-02-09",
          sex: "F",
          address: "Rue A",
          city: "Ville",
          postal_code: "0100",
          handicap: 0,
        },
        is_performance: false,
        custom_field_values: { avs: "AVS-FICTIF", pin: "secret", extra: ["S", "M"], season: "wrong" },
        player_consent_status: "granted",
        auth_email: "a@noemail.local",
      },
      { ...m, id: "mb", user_id: "b", profiles },
      { ...m, id: "mx", user_id: "outside", club_id: "B" },
      { ...m, id: "mh", user_id: "hidden", is_active: false },
      { ...m, id: "my", user_id: "coach", role: "coach" },
      ...["z", "d", "c", "off"].map((id) => ({
        ...m,
        role: "parent",
        id: "m" + id,
        user_id: id,
        is_active: id !== "off",
        profiles: { last_name: id, phone: "0123" },
        auth_email: id + "@example.invalid",
      })),
    ],
    playerFields: [
      { ...field, id: "avs", label: "Numéro AVS" },
      { ...field, id: "pin", label: "PIN Swiss Golf" },
      { ...field, id: "extra", field_type: "checkbox", label: "Taille" },
      { ...field, id: "season", label: "Taille", scope: "season" },
      { ...field, id: "old", is_active: false, label: "Old" },
      { ...field, id: "foreign", club_id: "B", label: "No" },
      { ...field, id: "restricted", visibility: "restricted", label: "Private" },
      { ...field, id: "private", is_sensitive: true, label: "Confidentiel" },
      { ...field, id: "password", label: "Test", field_key: "mot_de_passe" },
      { ...field, id: "coach", label: "Staff", applies_to_roles: ["coach"] },
    ],
    records: [
      {
        club_member_id: "ma",
        registration_status: "active",
        membership_status: "overdue",
        playing_right_status: "paid",
        group_id: "g2",
        custom_field_values: { season: 0 },
      },
    ],
    guardians: {
      parents: [],
      all_links: [
        ...["c", "z", "d", "c", "off"].map((id) => ({
          player_id: "a",
          guardian_user_id: id,
          is_primary: id === "z",
          can_view: true,
        })),
        { player_id: "b", guardian_user_id: "c", can_view: false },
      ],
    },
    groups: [
      { id: "g1", club_season_id: "now", name: "Bleu", players: [{ player_user_id: "a" }] },
      { id: "g2", club_season_id: "now", name: "Vert", players: [] },
      { id: "g3", club_season_id: "old", name: "Ancien", players: [{ player_user_id: "b" }] },
    ],
  };
}
function directory(source = fixture(), locale: AppLocale = "fr") {
  return buildJuniorDirectory(
    source,
    (k) => {
      assert.ok(messages[locale][k], k);
      return messages[locale][k];
    },
    locale,
    new Date(2026, 5, 4),
  );
}
test("one active club player per row, season only, primary parent first, all allowed parents, zero and false retained", () => {
  const source = fixture();
  source.members.push(source.members[0]);
  const data = directory(source);
  assert.deepEqual(
    data.rows.map((r) => r.id),
    ["a", "b"],
  );
  const v = data.rows[0].values;
  assert.deepEqual(
    [v.age, v.sex, v.handicap, v.performance, v.groups, v.membership, v.email],
    [12, "Femme", 0, "Non", "Bleu, Vert", "En retard", ""],
  );
  assert.deepEqual(
    [v.name1, v.mail1, v.phone1, v.name2, v.name3, v.name4],
    ["z", "z@example.invalid", "0123", "c", "d", undefined],
  );
  assert.ok(presetKeys(data, "family").includes("phone3"));
  assert.equal(v["field:permanent:extra"], "S, M");
  assert.equal(v["field:season:season"], 0);
  assert.equal(new Set(data.columns.map((c) => c.title)).size, data.columns.length);
  assert.deepEqual(
    data.columns.filter((c) => c.key.startsWith("field:")).map((c) => c.key),
    [avs, "field:permanent:extra", "field:season:season"],
  );
  assert.deepEqual(
    directory({ ...source, academyActiveIds: ["a", "hidden"] }).rows.map((r) => r.id),
    ["a"],
  );
});
test("page filters, manual list and season can be combined with group and missing data filters", () => {
  const data = directory();
  const ids = (q: Partial<Selection>) => selectPlayers(data, { ...selection, ...q }).map((r) => r.id);
  assert.deepEqual(ids({ scope: "filtered" }), ["b"]);
  assert.deepEqual(ids({ scope: "manual" }), ["a"]);
  assert.deepEqual(ids({ scope: "registered", group: "g2", dossier: "due" }), ["a"]);
  assert.deepEqual(ids({ group: "g1", dossier: "address" }), []);
  for (const dossier of ["incomplete", "avs", "address", "parent"] as const)
    assert.deepEqual(ids({ group: "none", dossier }), ["b"]);
  assert.deepEqual(ids({ group: "g3" }), []);
  const noSeason = directory({ ...fixture(), seasonId: "" });
  assert.deepEqual(noSeason.groups, []);
  assert.ok(!noSeason.columns.some((c) => c.key === "registration" || c.category === "season"));
  assert.equal(noSeason.rows[1].incomplete, false);
});
test("custom AVS only, masked preview and explicit confirmation, no credentials even with forged template", () => {
  const data = directory();
  assert.deepEqual(
    data.rows.map((r) => r.values.avsStatus),
    ["Renseigné", "Manquant"],
  );
  for (const preset of ["base", "fees", "family", "reminder"] as const) assert.ok(!presetKeys(data, preset).includes(avs));
  assert.ok(presetKeys(data, "reminder").includes("avsStatus"));
  assert.deepEqual(exportTable(data, selection, [avs], "preview", true).rows, [["•••.••••.••••.••"], [""]]);
  assert.throws(() => exportTable(data, selection, [avs], "download"), /Confirmation/);
  assert.deepEqual(exportTable(data, selection, [avs], "download", true).rows, [["AVS-FICTIF"], [""]]);
  assert.throws(() => exportTable(data, selection, ["field:permanent:pin"], "download", true));
  assert.throws(() => exportTable(data, selection, [], "download"));
  assert.throws(() => exportTable(data, { ...selection, group: "unknown" }, ["last"], "download"));
  const input = [
    null,
    {},
    { name: " Club ", format: "csv", keys: [avs, "last", "field:permanent:pin", "first", "last", 42], players: ["a"] },
  ];
  const [template] = parseTemplates(input);
  assert.deepEqual(Object.keys(template).sort(), ["format", "keys", "name"]);
  assert.deepEqual(
    selectedColumns(data, template.keys).map((c) => c.key),
    ["last", "first"],
  );
  assert.deepEqual(reorder(["first", "last", "age"], 2, 0), ["age", "first", "last"]);
  assert.equal(directory({ ...fixture(), playerFields: [] }).hasAvs, false);
});
test("AVS synonyms, German labels and credential aliases receive the same protections", () => {
  const source = fixture(),
    f = source.playerFields[0];
  const synonyms = [
    "AHV-Nummer",
    "N° AVS",
    "NAVS13",
    "N. AVS",
    "Swiss social insurance number",
    "Numero AVS",
    "avsNo",
    "A.V.S.",
  ];
  source.playerFields = [
    ...synonyms,
    "Code PIN",
    "swiss_golf_pin",
    "Passwort",
    "Mot de passe",
    "Password",
    "PIN-Code",
    "NIP",
    "P.I.N.",
    "PINSwissGolf",
  ].map((label, i) => ({ ...f, label, id: String(i) }));
  const custom = directory(source).columns.filter((c) => c.key.startsWith("field:"));
  assert.deepEqual(
    custom.map((c) => c.title),
    synonyms,
  );
  assert.ok(custom.every((c) => c.avs));
  source.playerFields = [{ ...f, id: "other", label: "Identifiant" }];
  source.members[0].custom_field_values = { other: "756." + "0".repeat(10) };
  const renamed = directory(source);
  assert.equal(renamed.hasAvs, false);
  assert.throws(() => exportTable(renamed, selection, ["field:permanent:other"], "download"), /Confirmation/);
});
test("refreshed recipients, definitions and selected values must still match preview", () => {
  const before = directory();
  const source = fixture();
  assert.ok(sameExport(before, directory(), selection, ["last", avs]));
  source.members[0].custom_field_values = { avs: "UPDATED" };
  assert.equal(sameExport(before, directory(source), selection, [avs]), false);
  assert.ok(sameExport(before, directory(source), selection, ["last"]));
  source.playerFields[0].label = "PIN";
  assert.equal(sameExport(before, directory(source), selection, [avs]), false);
  source.members[0].is_active = false;
  assert.equal(sameExport(before, directory(source), selection, ["last"]), false);
});
test("all four languages resolve messages, headings and dynamic statuses", () => {
  for (const locale of ["fr", "en", "de", "it"] as const) {
    const data = directory(fixture(), locale);
    assert.ok(data.rows[0].values.registration);
    for (const [key, translations] of Object.entries(managerExportEntries)) {
      const text = messages[locale]["manager.export." + key];
      assert.ok(text, key);
      assert.deepEqual(text.match(/\{\w+\}/g)?.sort(), translations[0].match(/\{\w+\}/g)?.sort());
    }
  }
});
test("downloaded Excel contains just requested visible columns, dates, literal text, frozen headings and filters", async () => {
  const data = directory();
  const table = exportTable(data, selection, ["postal_code", "birth", "last", "handicap", "phone1"], "download");
  table.rows[0][2] = "=1+1";
  const bytes = await juniorExcel(table, "Juniors");
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes.buffer as ArrayBuffer);
  assert.equal(book.worksheets.length, 1);
  const sheet = book.worksheets[0];
  assert.equal(sheet.rowCount, 3);
  assert.equal(sheet.columnCount, 5);
  assert.deepEqual(sheet.getRow(1).values, [, "Code postal", "Date de naissance", "Nom", "Handicap", "Tél. parent 1"]);
  assert.equal(sheet.getCell("A2").value, "0100");
  assert.equal((sheet.getCell("B2").value as Date).toISOString(), "2014-02-09T00:00:00.000Z");
  assert.equal(sheet.getCell("C2").type, ExcelJS.ValueType.String);
  assert.equal(sheet.getCell("D2").value, 0);
  assert.equal(sheet.getCell("E2").value, "0123");
  assert.equal(sheet.views[0].state, "frozen");
  assert.equal(sheet.autoFilter, "A1:E3");
  assert.equal(
    downloadName("École / Test", "2026", "xlsx", new Date(2026, 0, 2)),
    "activitee-juniors-ecole-test-2026-2026-01-02.xlsx",
  );
});
test("CSV is UTF-8 with BOM, semicolons, explicit text for formula prefixes, and escaped quotes and line breaks", async () => {
  const table: JuniorTable = {
    columns: [{ key: "last", title: "=bad", category: "profile" }],
    rows: [['Été; "test"\nsuite'], [" \t=1"], ["+41 123"], ["@test"], [-1]],
  };
  const text = juniorCsv(table);
  assert.equal(text, '\uFEFF"\'=bad"\r\n"Été; ""test""\nsuite"\r\n"\' \t=1"\r\n"\'+41 123"\r\n"\'@test"\r\n"-1"\r\n');
  const blob = await juniorFile(table, "csv", "Juniors");
  assert.equal(blob.type, "text/csv;charset=utf-8");
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), new TextEncoder().encode(text));
});
test("Manager reads are scoped, authenticated, uncached, cancellable and reject failed or mismatched sources", async () => {
  const source = fixture(),
    signal = new AbortController().signal;
  const scope = { clubId: "A", seasonId: "now" };
  let club = "A",
    deny = false;
  const calls: string[] = [];
  const request: typeof fetch = async (url, options) => {
    calls.push(String(url));
    assert.equal(new Headers(options?.headers).get("Authorization"), "Bearer mock");
    assert.equal(options?.cache, "no-store");
    assert.equal(options?.signal, signal);
    if (String(url).endsWith("guardians"))
      return deny ? new Response(null, { status: 403 }) : Response.json(source.guardians);
    if (String(url).endsWith("roster"))
      return Response.json({ organization: { id: club, org_type: "club" }, groups: [], roster: [] });
    return Response.json(source);
  };
  assert.equal((await loadJuniorSource(scope, "mock", signal, request)).clubId, "A");
  assert.deepEqual(calls, [
    "/api/manager/clubs/A/members",
    "/api/manager/clubs/A/guardians",
    "/api/manager/clubs/A/seasons/now/records",
    "/api/manager/organizations/A/roster",
  ]);
  await assert.rejects(loadJuniorSource(scope, "", signal, request));
  club = "B";
  await assert.rejects(loadJuniorSource(scope, "mock", signal, request));
  club = "A";
  deny = true;
  await assert.rejects(loadJuniorSource(scope, "mock", signal, request));
});
test("Manager APIs read all custom permanent and seasonal values beyond the first 1,000", async () => {
  const tables = managerFixture();
  const ids = Array.from({ length: 101 }, (_, i) => "player-" + i);
  const fields = Array.from({ length: 10 }, (_, i) => "col" + i);
  tables.club_members.push(...ids.map((id) => ({ id, user_id: id, club_id: "A", role: "player", is_active: true })));
  tables.club_seasons = [{ id: "now", club_id: "A" }];
  tables.club_player_fields = fields.map((id) => ({
    id,
    club_id: "A",
    label: id,
    is_active: true,
    field_type: "text",
    applies_to_roles: ["player"],
  }));
  tables.club_player_season_records = ids.map((id) => ({ id, club_member_id: id, club_season_id: "now" }));
  tables.club_member_player_field_values = ids.flatMap((id) =>
    fields.map((f) => ({ club_member_id: id, field_id: f, value_text: id + f })),
  );
  tables.club_player_season_field_values = ids.flatMap((id) =>
    fields.map((f) => ({ club_player_season_record_id: id, field_id: f, value_json: id + f })),
  );
  const h = managerDatabase(tables, { maxRows: 1000, applyOrder: true });
  Object.assign(h.db, { schema: () => h.db });
  for (const [path, prop] of [
    ["members", "members"],
    ["seasons/[seasonId]/records", "records"],
  ]) {
    const route = loadManagerModule("app/api/manager/clubs/[clubId]/" + path + "/route.ts", h.mocks);
    const response = await route.GET(managerRequest("GET"), { params: Promise.resolve({ clubId: "A", seasonId: "now" }) });
    const json = await response.json();
    assert.equal(response.status, 200, json.error);
    for (const id of ids)
      assert.equal(json[prop].find((r: { id: string }) => r.id === id).custom_field_values.col9, id + "col9");
  }
  assert.equal(h.writes.length, 0);
});
