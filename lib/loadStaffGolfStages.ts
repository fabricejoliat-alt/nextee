import { supabase } from "@/lib/supabaseClient";
import { organizationFetch } from "@/lib/organizationFetch";
import type { ClubStages } from "./golfStage";

// Legacy screens read the basic profile directly. Use the same authorization
// as the staff dossier to supplement it with club-specific achievements.
export async function loadStaffGolfStages(player: string, clubs: string[]) {
  const { data } = await supabase.auth.getSession();
  if (!data.session || !clubs.length) return;
  const response = await organizationFetch(
    "/api/coach/players/" + encodeURIComponent(player) + "/access",
    {
      headers: { Authorization: "Bearer " + data.session.access_token },
      cache: "no-store",
    },
  );
  if (!response.ok) return;
  const stages: ClubStages = (await response.json()).profile?.golfStages ?? {};
  return Object.fromEntries(
    Object.entries(stages).filter(([id]) => clubs.includes(id)),
  );
}
