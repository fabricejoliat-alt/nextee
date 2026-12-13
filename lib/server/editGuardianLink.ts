import type { SupabaseClient } from "@supabase/supabase-js";

export async function editGuardianLink(
  db: SupabaseClient, clubId: string, playerId: string, guardianId: string,
  relation: string, isPrimary: boolean,
) {
  if (!["parent", "mother", "father", "legal_guardian", "other"].includes(relation) || playerId === guardianId)
    return { status: 400, error: "Relation invalide." };

  const pair = { player_id: playerId, guardian_user_id: guardianId };
  const scopes = await db.from("player_guardian_scopes")
    .select("organization_id,status,can_view").match(pair);
  if (scopes.error) throw scopes.error;
  const own = scopes.data.find(row => row.organization_id === clubId);
  if (!own?.can_view || !["active", "pending"].includes(own.status))
    return { status: 403, error: "Lien familial indisponible dans ce club." };

  const current = await db.from("player_guardians").select("relation,is_primary").match(pair).single();
  if (current.error) throw current.error;
  if (current.data.relation === relation && current.data.is_primary === isPrimary)
    return { status: 200, ok: true };
  // The relationship is global. A manager cannot change another club's family record.
  if (scopes.data.some(row => row.organization_id !== clubId))
    return { status: 409, error: "Ce lien familial est partagé avec une autre organisation. Contactez l’administration ActiviTee." };

  const saved = await db.from("player_guardians").update({ relation, is_primary: isPrimary })
    .match(pair).match(current.data).select("relation,is_primary").maybeSingle();
  if (saved.error) throw saved.error;
  if (saved.data?.relation !== relation || saved.data?.is_primary !== isPrimary)
    return { status: 409, error: "Le lien familial a changé. Rechargez la fiche et réessayez." };
  return { status: 200, ok: true };
}
