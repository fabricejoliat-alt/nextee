import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("Net and gross include the club's active players with their points, independently of consent", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth;
      create function auth.uid() returns uuid language sql as $$ select md5('viewer')::uuid $$;
      create function is_org_staff_member(uuid,uuid) returns boolean language sql as $$ select false $$;
      create function om_period_slot(date) returns smallint language sql as $$ select 3::smallint $$;
      create function om_period_limit(smallint) returns int language sql as $$ select 15 $$;
      create table profiles(id uuid primary key, first_name text, last_name text);
      create table club_members(user_id uuid, club_id uuid, role text, is_active boolean, is_performance boolean, player_consent_status text);
      create table academy_roster_entries(academy_id uuid,player_id uuid,status text);
      create table player_guardians(player_id uuid, guardian_user_id uuid, can_view boolean);
      create table golf_rounds(id uuid, start_at timestamptz, competition_name text);
      create table om_tournament_scores(round_id uuid, player_id uuid, organization_id uuid, competition_level text,
        competition_format text, rounds_18_count int, total_points_net numeric, total_points_brut numeric, occurred_on date, calculated_at timestamptz);
      create table om_bonus_entries(player_id uuid, organization_id uuid, occurred_on date, points_net numeric, points_brut numeric);
      insert into profiles select md5(name)::uuid,name,'' from unnest(array['viewer','pending','zero','inactive','suspended','ended','other']) name;
      insert into club_members select id,md5(case when first_name='other' then 'other' else 'club' end)::uuid,
        'player',first_name <> 'inactive',first_name='viewer',case when first_name='viewer' then 'granted' else 'pending' end from profiles;
      insert into club_members values(md5('deleted')::uuid,md5('club')::uuid,'player',true,true,'granted');
      insert into academy_roster_entries select md5('club')::uuid,id,first_name from profiles where first_name in ('pending','suspended','ended');
      insert into om_bonus_entries select id,md5('club')::uuid,'2026-10-01',
        case when first_name='pending' then 12 else 5 end,case when first_name='viewer' then 15 else 3 end
        from profiles where first_name <> 'zero';
    `);
    const original = await readFile(new URL("../supabase/migrations/20260412_multi_club_om_tournament_scores.sql", import.meta.url), "utf8");
    await db.exec(original.slice(original.indexOf("create or replace function public.om_ranking_snapshot("),
      original.indexOf("create or replace function public.om_recompute_round(")));
    await db.exec("alter function om_ranking_snapshot(uuid,date,date) rename to om_ranking_snapshot_business");
    await db.exec(await readFile(new URL("../supabase/migrations/20261224_merit_active_players.sql", import.meta.url), "utf8"));
    const sql = "select full_name,rank_net,rank_brut,total_points_net::int net,total_points_brut::int gross from om_ranking_snapshot_business(md5($1)::uuid,'2026-01-01','2026-11-29')";
    assert.deepEqual((await db.query(sql, ["club"])).rows, [
      {full_name:"pending",rank_net:1,rank_brut:2,net:12,gross:3},
      {full_name:"viewer",rank_net:2,rank_brut:1,net:5,gross:15},
      {full_name:"zero",rank_net:3,rank_brut:3,net:0,gross:0},
    ]);
    await assert.rejects(db.query(sql, ["other"]), /forbidden/);
  } finally {
    await db.close();
  }
});
