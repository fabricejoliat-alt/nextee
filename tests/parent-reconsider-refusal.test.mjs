import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const migration = name => readFileSync(`supabase/migrations/${name}.sql`, "utf8");

test("a parent can reverse their existing refusal but cannot override another refusal or a withdrawal", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create table auth.users(id uuid, email text, email_confirmed_at timestamptz);
      create schema extensions;
      create function extensions.digest(text,text) returns bytea language sql as $$ select sha256(convert_to($1,'UTF8')) $$;
      create table clubs(id uuid primary key);
      create function legal_document_actor_allowed(uuid,uuid,uuid,text) returns boolean language sql as $$ select true $$;
      create function legal_version_matches_document(uuid,uuid) returns boolean language sql as $$ select true $$;
      create table legal_parent_challenges(id uuid, used_at timestamptz);
      create table legal_conflict_resolutions(document_id uuid,beneficiary_id uuid,club_scope uuid,resolved_at timestamptz);
    `);
    const foundation = migration("20261020_legal_documents_foundation");
    await db.exec(foundation.slice(foundation.indexOf("create table public.legal_documents"), foundation.indexOf("create table public.legal_current_state")));
    const state = foundation.slice(foundation.indexOf("create table public.legal_current_state"));
    await db.exec(state.slice(0, state.indexOf(");") + 2));
    await db.exec(migration("20261108_parent_code_control"));
    const [club, doc, version, child, mother, father] = Array.from({length:6}, () => randomUUID());
    await db.exec(`
      update legal_parent_code_control set required=false;
      insert into clubs values ('${club}');
      insert into legal_documents(id,document_key,kind,purpose_key,scope,club_id,action_kind,active,applicability)
        values ('${doc}','test','parent_authorization','service.parent_authorization','club','${club}','authorize',true,'{"rule":"all_members","status":"approved"}');
      insert into legal_versions(id,document_id,version_number,snapshot,content_sha256,published_by)
        values ('${version}','${doc}',1,'{}','test','${mother}');
    `);
    const presentations = new Map();
    for (const parent of [mother, father]) {
      const id = randomUUID();
      presentations.set(parent,id);
      await db.exec(`insert into auth.users values ('${parent}','verified@example.invalid',now());
        insert into legal_presentations(id,actor_id,beneficiary_id,actor_role,authority,document_id,version_id,club_id,locale,rendered_snapshot,rendered_sha256)
        values ('${id}','${parent}','${child}','parent','verified_representative','${doc}','${version}','${club}','fr','{}',encode(extensions.digest('{}','sha256'),'hex'));`);
    }
    const decide = (parent, decision) => db.query("select decide_legal_document($1,$2,$3,$4,null)",
      [presentations.get(parent), parent, decision, randomUUID()]);
    await decide(mother,"refused");
    const patch = migration("20261218_parent_reconsider_own_refusal");
    await db.exec(patch);
    await db.exec(patch);
    await assert.rejects(decide(father,"authorized"), /Withdrawal conflict requires review/);
    await decide(mother,"authorized");
    assert.deepEqual((await db.query("select decision, conflict from legal_current_state")).rows, [{decision:"authorized", conflict:false}]);
    assert.equal((await db.query("select count(*)::int as n from legal_decisions")).rows[0].n, 2);
    await decide(mother,"withdrawn");
    await decide(mother,"refused");
    await assert.rejects(decide(mother,"authorized"), /Withdrawal conflict requires review/);
    await db.query("insert into legal_conflict_resolutions values ($1,$2,$3,clock_timestamp())",[doc,child,club]);
    await decide(father,"refused");
    await decide(mother,"refused");
    await assert.rejects(decide(mother,"authorized"), /Withdrawal conflict requires review/);
  } finally { await db.close(); }
});
