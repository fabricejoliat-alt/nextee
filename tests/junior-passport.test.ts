import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  levels,
  skills,
  instruction,
  scoreRange,
  playingTest,
  earned,
  activeLevel,
  workshopLevel,
  exerciseCard,
  photo,
  type Mark,
} from "../lib/juniorPassport.ts";
test("Every Swiss Golf 2025 activity has a level-specific illustrated card", () => {
  const images = new Set<string>();
  for (const level of levels)
    for (const [skill] of skills) {
      assert.ok(instruction(level, skill).length > 20);
      assert.ok(exerciseCard(level, skill).caption.length > 5);
      const path = photo(level, skill);
      assert.ok(existsSync("public" + path), path);
      images.add(path);
    }
  assert.equal(images.size, 33);
  assert.deepEqual(
    levels.map((l) => scoreRange(l, "putting")?.target),
    [24, 22, 20],
  );
});
test("A badge requires all eleven tests at this and previous levels", () => {
  const marks: Mark[] = levels.flatMap((level) =>
    skills.map(([skill]) => ({
      level,
      skill,
      passed: true,
      score: null,
      credited_by: "Coach",
      updated_at: "2026-12-13",
    })),
  );
  assert.equal(earned(marks, "Or"), true);
  assert.equal(activeLevel(marks.slice(0, 11)), "Argent");
  assert.equal(earned(marks.slice(1), "Or"), false);
  const p = {
    org: "club",
    club: "Genève",
    player: "junior",
    name: "Junior",
    status: "learning" as const,
    marks,
  };
  assert.equal(workshopLevel({ ...p, marks: marks.slice(0, 10) }), "Bronze");
  assert.equal(workshopLevel({ ...p, marks: marks.slice(0, 11) }), "Argent");
  assert.equal(workshopLevel({ ...p, marks: [], medal: "Argent" }), "Or");
  assert.equal(workshopLevel({ ...p, marks: [], status: "ap" }), null);
  assert.equal(workshopLevel(p), null);
});
test("Course card measures strokes against actual pars, including a variable Gold course", () => {
  const card = [
    { par: 3, strokes: 5 },
    { par: 4, strokes: 6 },
    { par: 5, strokes: 7 },
  ];
  assert.deepEqual(playingTest("Bronze", card), { score: 18, passed: true });
  assert.deepEqual(
    playingTest("Bronze", [{ par: 3, strokes: 6 }, ...card.slice(1)]),
    { score: 19, passed: false },
  );
  assert.equal(playingTest("Argent", card), null);
  assert.equal(
    playingTest(
      "Bronze",
      card.map((h) => ({ ...h, par: 4 })),
    ),
    null,
  );
  assert.equal(
    playingTest("Or", Array(9).fill({ par: 3, strokes: 5 }))?.passed,
    true,
  );
});
test("Migration gates ordinary attempts, keeps existing history and closes passport writes on AP", async () => {
  const db = await PGlite.create();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;
 create table organizations(id uuid primary key,name text,country_code text,org_type text);
 create table profiles(id uuid primary key,handicap numeric);
 create table club_members(club_id uuid,user_id uuid,role text,is_active boolean);
 create table player_validation_attempts(player_id uuid);
 insert into organizations values('00000000-0000-0000-0000-000000000001','Golf Club de Sion',null,'club');
 insert into profiles values('00000000-0000-0000-0000-000000000002',null);
 insert into club_members select organizations.id,profiles.id,'player',true from organizations,profiles;
 insert into player_validation_attempts select id from profiles;`);
    await db.exec(
      readFileSync("supabase/migrations/20261226_junior_passport.sql", "utf8"),
    );
    assert.equal(
      (
        await db.query<{ country_code: string }>(
          "select country_code from organizations",
        )
      ).rows[0].country_code,
      "CH",
    );
    await assert.rejects(
      db.exec("insert into player_validation_attempts select id from profiles"),
      /AP requise/,
    );
    await db.exec(
      "insert into junior_passports(organization_id,player_id,status) select club_id,user_id,'learning' from club_members",
    );
    const mark =
      "insert into junior_passport_marks(organization_id,player_id,level,skill,passed,credited_by) select club_id,user_id,'Bronze','putting',true,'Coach' from club_members";
    await db.exec(mark);
    await db.exec("set role authenticated");
    await assert.rejects(
      db.exec("select * from junior_passport_marks"),
      /permission denied/,
    );
    await db.exec("reset role");
    const finalMark = {
      organization_id: "00000000-0000-0000-0000-000000000001",
      player_id: "00000000-0000-0000-0000-000000000002",
      level: "Or",
      skill: "core",
      passed: true,
      credited_by: "Coach",
      updated_at: new Date().toISOString(),
    };
    const finish = () =>
      db.query("select junior_passport_finish($1::jsonb)", [
        JSON.stringify(finalMark),
      ]);
    await assert.rejects(finish(), /trois niveaux/);
    assert.equal(
      (
        await db.query<{ n: number }>(
          "select count(*)::int n from junior_passport_marks",
        )
      ).rows[0].n,
      1,
    );
    for (const level of levels)
      for (const [skill] of skills)
        if (level !== "Or" || skill !== "core")
          await db.query(
            "insert into junior_passport_marks(organization_id,player_id,level,skill,passed,credited_by) select club_id,user_id,$1,$2,true,'Coach' from club_members on conflict do nothing",
            [level, skill],
          );
    await finish();
    await db.exec(
      "insert into player_validation_attempts select id from profiles;",
    );

    await assert.rejects(db.exec(mark), /Passeport fermé/);
    assert.equal(
      (
        await db.query<{ n: number }>(
          "select count(*)::int n from player_validation_attempts",
        )
      ).rows[0].n,
      2,
    );
  } finally {
    await db.close();
  }
});

test("Only managers can suspend an index, confirm AP and enter a first handicap", async () => {
  const db = await PGlite.create();
  const id = (n: number) => "00000000-0000-4000-8000-00000000000" + n;
  const [club, player, manager, coach] = [1, 2, 3, 4].map(id);
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;
 create table organizations(id uuid primary key,name text,country_code text,org_type text);
 create table profiles(id uuid primary key,handicap numeric);
 create table app_admins(user_id uuid);
 create table club_members(club_id uuid,user_id uuid,role text,is_active boolean);
 create table player_validation_attempts(player_id uuid);
 create table player_handicap_history(id uuid primary key default gen_random_uuid(),user_id uuid,effective_date date,value numeric,note text,created_by uuid,unique(user_id,effective_date));
 insert into organizations values('${club}','Genève','CH','club');
 insert into profiles values('${player}',43.4),('${manager}',null),('${coach}',null);
 insert into club_members values('${club}','${player}','player',true),('${club}','${manager}','manager',true),('${club}','${coach}','coach',true);`);
    for (const name of [
      "20261226_junior_passport",
      "20261227_player_golf_status",
      "20261228_junior_workshop_progression",
    ])
      await db.exec(
        readFileSync("supabase/migrations/" + name + ".sql", "utf8"),
      );
    const stage = (actor: string, value: string) =>
      db.query("select set_junior_stage($1,$2,$3,$4)", [
        actor,
        club,
        player,
        value,
      ]);
    const current = async () =>
      Number(
        (
          await db.query<{ handicap: string }>(
            "select handicap from profiles where id=$1",
            [player],
          )
        ).rows[0].handicap ?? -100,
      );
    const save = (
      actor: string,
      action: string,
      value: number,
      entry: string | null = null,
    ) =>
      db.query(
        "select save_golf_handicap($1,$2,$3,$4,$5,current_date,$6,null)",
        [actor, actor === player ? null : club, player, action, entry, value],
      );
    await assert.rejects(stage(coach, "Or"), /locked/);
    await stage(manager, "learning");
    assert.equal(await current(), -100);
    for (const l of [...levels, "learning"])
      await assert.rejects(stage(coach, l), /locked/);
    const validate = (l: string, skill: string) =>
      db.query(
        "insert into junior_passport_marks(organization_id,player_id,coach_id,level,skill,passed,credited_by) values($1,$2,$3,$4,$5,true,'Coach') on conflict(organization_id,player_id,level,skill) do update set passed=true",
        [club, player, coach, l, skill],
      );
    for (const [skill] of skills.slice(0, 10)) await validate("Bronze", skill);
    await assert.rejects(validate("Argent", "putting"), /verrouillé/);
    await validate("Bronze", "core");
    await assert.rejects(validate("Bronze", "core"), /verrouillé/);
    await validate("Argent", "putting");
    await assert.rejects(validate("Or", "putting"), /verrouillé/);
    await stage(manager, "Argent");
    await validate("Or", "putting");
    await assert.rejects(stage(coach, "ap"), /locked/);
    await assert.rejects(save(player, "create", 22), /locked/);
    await stage(manager, "ap");
    assert.equal(await current(), 43.4);
    await assert.rejects(stage(coach, "Bronze"), /locked/);
    await save(manager, "create", 41);
    assert.equal(await current(), 41);
    const entry = (
      await db.query<{ id: string }>("select id from player_handicap_history")
    ).rows[0].id;
    await save(manager, "edit", 40, entry);
    assert.equal(await current(), 40);
    await save(manager, "delete", 0, entry);
    assert.equal(await current(), -100);
    await assert.rejects(save(player, "create", 44), /locked/);
    await save(manager, "create", 54);
    assert.equal(await current(), 54);
  } finally {
    await db.close();
  }
});

test("Coach API refuses manual promotion, bulk imports, skips and AP even from old clients", async () => {
  const { managerDatabase, managerRequest, loadManagerModule } = await import(
    "./helpers/managerRouteHarness.ts"
  );
  const org = "10000000-0000-4000-8000-000000000001";
  const player = "10000000-0000-4000-8000-000000000002";
  const harness = managerDatabase(
    {
      organizations: [
        { id: org, name: "Club", country_code: "CH", org_type: "club" },
      ],
      profiles: [
        { id: "coach", first_name: "Coach" },
        { id: player, handicap: null },
      ],
      junior_passports: [
        { organization_id: org, player_id: player, status: "learning" },
      ],
      junior_passport_marks: [],
    },
    { rpcResult: true },
  );
  const route = loadManagerModule<{
    POST: (request: Request) => Promise<Response>;
  }>("app/api/coach/passport/route.ts", {
    "@/app/api/messages/_lib": {
      requireCaller: async () => ({
        supabaseAdmin: harness.db,
        callerId: "coach",
      }),
    },
    "@/app/api/player/access": { bearerTokenFromRequest: () => "test" },
    "@/app/api/coach/players/_access": {
      resolveCoachPlayerAccess: async () => ({
        sensitiveClubIds: [org],
        isManagerForSharedClub: false,
      }),
    },
  });
  const submit = (
    action: string,
    level: string,
    extra: Record<string, unknown> = {},
  ) =>
    route.POST(
      managerRequest("POST", {
        org,
        action,
        level,
        stage: level,
        skill: "bunker",
        rows: [{ player, score: 3 }],
        ...extra,
      }),
    );
  for (const action of ["stage", "start", "ap", "import"])
    assert.equal((await submit(action, "Argent")).status, 403);
  for (const action of ["credit", "mark"])
    assert.equal((await submit(action, "Argent")).status, 409);
  assert.equal(
    (
      await submit("mark", "Bronze", {
        rows: [{ player, level: "Or", score: 6 }],
      })
    ).status,
    409,
  );
  assert.equal(
    (await submit("mark", "Bronze", { confirmAP: true })).status,
    403,
  );
  assert.equal(harness.writes.length, 0);
  assert.equal((await submit("mark", "Bronze")).status, 200);
  assert.equal(harness.writes[0].values[0].passed, true);
  assert.equal(harness.writes[0].values[0].level, "Bronze");
});
