import type { SupabaseClient } from "@supabase/supabase-js";
import { golfStage, type Mark } from "../juniorPassport.ts";
import type { ClubStages } from "../golfStage";

type Entry = { org: string; player: string; handicap: number | null };

/** Pass only authorized player/club pairs. Never load scores, notes or names for a list. */
export async function readGolfStages(db: SupabaseClient, entries: Entry[]) {
  const result = new Map<string, ClubStages>();
  const byClub = new Map<string, Set<string>>();
  for (const { org, player, handicap } of entries) {
    if (handicap !== null || !org || !player) continue;
    if (!byClub.has(org)) byClub.set(org, new Set());
    byClub.get(org)!.add(player);
  }
  if (!byClub.size) return result;
  const clubs = await db
    .from("organizations")
    .select("id,org_type,country_code")
    .in("id", [...byClub.keys()]);
  if (clubs.error) throw clubs.error;
  for (const club of clubs.data ?? []) {
    if (club.org_type !== "club" || club.country_code?.toUpperCase() !== "CH")
      continue;
    const players = [...(byClub.get(club.id) ?? [])];
    // 20 x 33 possible passes stays below the PostgREST response limit.
    for (let index = 0; index < players.length; index += 20) {
      const batch = players.slice(index, index + 20);
      const [records, marks] = await Promise.all([
        db
          .from("junior_passports")
          .select("player_id,status,medal")
          .eq("organization_id", club.id)
          .in("player_id", batch),
        db
          .from("junior_passport_marks")
          .select("player_id,level,skill,passed")
          .eq("organization_id", club.id)
          .eq("passed", true)
          .in("player_id", batch),
      ]);
      if (records.error) throw records.error;
      if (marks.error) throw marks.error;
      for (const player of batch) {
        const record = records.data?.find((r) => r.player_id === player);
        const passed: Pick<Mark, "level" | "skill" | "passed">[] = (
          marks.data ?? []
        ).filter((r) => r.player_id === player);
        const stage = golfStage({
          status: record?.status ?? "unknown",
          medal: record?.medal,
          marks: passed,
        });
        result.set(player, { ...result.get(player), [club.id]: stage });
      }
    }
  }
  return result;
}
