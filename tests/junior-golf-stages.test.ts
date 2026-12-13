import test from "node:test";
import assert from "node:assert/strict";
import {
  golfStage,
  passportHighlights,
  skills,
  type Passport,
  type Mark,
} from "../lib/juniorPassport.ts";
import { stageLabel, clubStageLabel } from "../lib/golfStage.ts";
import { readGolfStages } from "../lib/server/golfStages.ts";
import {
  loadManagerModule,
  managerDatabase,
  managerFixture,
  managerRequest,
} from "./helpers/managerRouteHarness.ts";

const passport: Passport = {
  org: "A",
  club: "Genève",
  player: "player",
  name: "Junior",
  status: "learning",
  marks: [],
};
const bronze: Mark[] = skills.map(([skill]) => ({
  skill,
  level: "Bronze",
  score: null,
  passed: true,
  updated_at: "2026-12-13",
  credited_by: "coach",
}));

test("Home shows acquired stage separately from the next medal and skips completed workshops", () => {
  const p = {
    ...passport,
    marks: [bronze[0], { ...bronze[1], passed: false }],
  };
  const progress = passportHighlights(p);
  assert.equal(stageLabel(golfStage(p)), "En formation");
  assert.equal(progress?.count, 1);
  assert.equal(progress?.level, "Bronze");
  assert.deepEqual(
    progress?.next.map(([skill]) => skill),
    ["chip", "rules", "balance", "pitch"],
  );
  const last = passportHighlights({ ...passport, marks: bronze.slice(0, -1) });
  assert.deepEqual(
    last?.next.map(([skill]) => skill),
    ["core"],
  );
  assert.equal(golfStage({ ...passport, marks: bronze }), "Bronze");
  assert.equal(
    passportHighlights({ ...passport, marks: bronze })?.level,
    "Argent",
  );
  assert.equal(
    passportHighlights({ ...passport, medal: "Argent" })?.level,
    "Or",
  );
  assert.equal(passportHighlights({ ...passport, medal: "Or" }), null);
  assert.equal(
    passportHighlights({ ...passport, status: "ap", marks: bronze }),
    null,
  );
});

test("Staff sees only authorized pairs for Swiss clubs, with earned and recognized medals and AP without index", async () => {
  const { db } = managerDatabase({
    organizations: [
      { id: "A", org_type: "club", country_code: "ch" },
      { id: "B", org_type: "club", country_code: "CH" },
      { id: "C", org_type: "club", country_code: "FR" },
      { id: "D", org_type: "academy", country_code: "CH" },
    ],
    junior_passports: [
      { organization_id: "A", player_id: "player", status: "learning" },
      {
        organization_id: "B",
        player_id: "player",
        status: "learning",
        medal: "Argent",
      },
      {
        organization_id: "B",
        player_id: "private",
        status: "learning",
        medal: "Or",
      },
      { organization_id: "A", player_id: "ap", status: "ap", medal: "Bronze" },
    ],
    junior_passport_marks: bronze.map((mark) => ({
      ...mark,
      organization_id: "A",
      player_id: "player",
    })),
  });
  const stages = await readGolfStages(db as never, [
    ...["A", "B", "C", "D"].map((org) => ({
      org,
      player: "player",
      handicap: null,
    })),
    { org: "A", player: "private", handicap: null },
    { org: "A", player: "ap", handicap: null },
    { org: "A", player: "scratch", handicap: 0 },
    ...Array.from({ length: 22 }, (_, i) => ({
      org: "A",
      player: "junior" + i,
      handicap: null,
    })),
  ]);
  assert.deepEqual(stages.get("player"), { A: "Bronze", B: "Argent" });
  assert.equal(clubStageLabel(stages.get("player"), "B", "de"), "Silber");
  assert.deepEqual(stages.get("private"), { A: "learning" });
  assert.deepEqual(stages.get("ap"), { A: "ap" });
  assert.equal(stages.get("scratch"), undefined);
  assert.equal(stages.get("junior21")?.A, "learning");
});

test("New junior keeps an empty handicap distinct from a real zero and accepts decimal commas", async () => {
  for (const [handicap, expected] of [
    [null, null],
    ["  ", null],
    ["0", 0],
    [0, 0],
    ["43,4", 43.4],
  ] as const) {
    const tables = managerFixture();
    const h = managerDatabase(tables);
    const route = loadManagerModule(
      "app/api/admin/clubs/[clubId]/create-member/route.ts",
      h.mocks,
    );
    const response = await route.POST(
      managerRequest("POST", {
        role: "player",
        first_name: "Alice",
        last_name: "QA",
        birth_date: "2016-03-05",
        handicap,
      }),
      { params: Promise.resolve({ clubId: "A" }) },
    );
    assert.equal(response.status, 200, JSON.stringify(await response.json()));
    assert.equal(
      h.writes.find((write) => write.table === "profiles")?.values.handicap,
      expected,
    );
  }
});

test("Player dashboard uses the child's passport until AP, including an AP before the first handicap", async () => {
  for (const [handicap, status, expected, classic] of [
    [null, "learning", "Bronze", false],
    [null, "ap", "ap", true],
    [0, "learning", "ap", true],
  ] as const) {
    const { db, mocks } = managerDatabase({
      organizations: [
        { id: "A", org_type: "club", country_code: "CH", name: "Club" },
      ],
      profiles: [{ id: "junior", first_name: "Alice", handicap }],
      junior_passports: [{ organization_id: "A", player_id: "junior", status }],
      junior_passport_marks: bronze.map((row) => ({
        ...row,
        organization_id: "A",
        player_id: "junior",
      })),
      junior_passport_practice: [],
    });
    let loaded = false;
    const route = loadManagerModule("app/api/player/validations/route.ts", {
      ...mocks,
      "@/app/api/coach/players/_access": {},
      "@/app/api/validations/_lib": {
        resolveValidationPlayerAccess: async (_: string, child: string) => ({
          effectivePlayerId: child,
          viewerUserId: "parent",
          supabaseAdmin: db,
          organizationIds: ["A"],
          isParent: true,
          canRecordAttempts: false,
        }),
        loadValidationDashboard: async () => {
          loaded = true;
          return { sections: [{ id: "classic" }] };
        },
      },
    });
    const res = await route.GET(
      new Request("http://localhost/api/player/validations?child_id=junior", {
        headers: { Authorization: "Bearer test" },
      }),
    );
    const body = await res.json();
    assert.equal(res.status, 200, JSON.stringify(body));
    assert.equal(body.classic, classic);
    assert.equal(loaded, classic);
    assert.equal(body.golfStage, expected);
    assert.equal(body.canPractice, false);
    assert.equal(body.passports[0].player, "junior");
  }
});
