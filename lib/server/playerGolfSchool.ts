import type { SupabaseClient } from "@supabase/supabase-js";

export async function playerUsesGolfSchool(db: SupabaseClient, playerId: string, organizationIds: string[]) {
  const [profile, permission] = await Promise.all([
    db.from("profiles").select("handicap").eq("id", playerId).single(),
    organizationIds.length
      ? db.from("junior_passports").select("player_id").eq("player_id", playerId)
          .eq("status", "ap").in("organization_id", organizationIds).limit(1)
      : { data: [], error: null },
  ]);
  if (profile.error) throw profile.error;
  if (permission.error) throw permission.error;
  return profile.data.handicap == null && !permission.data?.length;
}
