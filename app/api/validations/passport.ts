import type { SupabaseClient } from "@supabase/supabase-js";
import type { Passport, Mark } from "@/lib/juniorPassport";
import { resolveCoachPlayerAccess } from "@/app/api/coach/players/_access";

export function problem(message: string, status = 400) {
  return Object.assign(new Error(message), { status });
}
export function failure(error: unknown) {
  const status =
    error instanceof Error && "status" in error ? Number(error.status) : 500;
  return Response.json(
    { error: error instanceof Error ? error.message : "Erreur de chargement." },
    { status: status >= 400 && status <= 599 ? status : 500 },
  );
}
export async function requirePassportCoach(
  db: SupabaseClient,
  actor: string,
  player: string,
  org: string,
) {
  const access = await resolveCoachPlayerAccess(db, actor, player, org);
  if (!access.sensitiveClubIds.includes(org))
    throw problem("Accès refusé.", 403);
  const auth = await db.rpc("organization_player_authorized", {
    p_org: org,
    p_player: player,
  });
  if (auth.error) throw auth.error;
  if (auth.data !== true) throw problem("Accès refusé.", 403);
  return access.isManagerForSharedClub;
}
export async function readPassports(
  db: SupabaseClient,
  org: string,
  ids: string[],
  includePractice = false,
): Promise<Passport[]> {
  if (!ids.length) return [];
  const club = await db
    .from("organizations")
    .select("name")
    .eq("id", org)
    .eq("org_type", "club")
    .ilike("country_code", "CH")
    .maybeSingle();
  if (club.error) throw club.error;
  if (!club.data) return [];
  const result: Passport[] = [];
  // A junior has at most 33 marks. Keep each query below PostgREST's row limit.
  for (let i = 0; i < ids.length; i += 20) {
    const batch = ids.slice(i, i + 20);
    const [profiles, records, marks, practice] = await Promise.all([
      db
        .from("profiles")
        .select("id,first_name,last_name,handicap")
        .in("id", batch),
      db
        .from("junior_passports")
        .select("player_id,status,updated_at,medal")
        .eq("organization_id", org)
        .in("player_id", batch),
      db
        .from("junior_passport_marks")
        .select(
          "player_id,level,skill,score,holes,passed,updated_at,credited_by",
        )
        .eq("organization_id", org)
        .in("player_id", batch),
      includePractice
        ? db
            .from("junior_passport_practice")
            .select("player_id,level,skill")
            .eq("organization_id", org)
            .in("player_id", batch)
        : { data: [], error: null },
    ]);
    for (const r of [profiles, records, marks, practice])
      if (r.error) throw r.error;
    for (const p of profiles.data ?? []) {
      const record = records.data?.find((r) => r.player_id === p.id);
      result.push({
        org,
        club: club.data.name,
        player: p.id,
        name: [p.first_name, p.last_name].filter(Boolean).join(" "),
        status: p.handicap != null ? "ap" : (record?.status ?? "unknown"),
        medal:record?.medal,
        apDate: record?.status === "ap" ? record.updated_at : undefined,
        marks: (marks.data ?? []).filter((m) => m.player_id === p.id) as Mark[],
        practiced: (practice.data ?? [])
          .filter((m) => m.player_id === p.id)
          .map((m) => m.level + "/" + m.skill),
      });
    }
  }
  return result;
}
type PlayerScope = {
  supabaseAdmin: SupabaseClient;
  effectivePlayerId: string;
  organizationIds: string[];
};
export async function playerPassports(access: PlayerScope) {
  return (
    await Promise.all(
      access.organizationIds.map((org) =>
        readPassports(
          access.supabaseAdmin,
          org,
          [access.effectivePlayerId],
          true,
        ),
      ),
    )
  ).flat();
}
export function usesClassic(passports: Passport[], orgCount: number) {
  return (
    (passports.length === 0 && orgCount > 0) ||
    passports.some((p) => p.status === "ap")
  );
}
