import type { SupabaseClient } from "@supabase/supabase-js";
import { managerMutationError } from "@/lib/server/managerMutationError";

export async function saveHandicap(
  db: SupabaseClient,
  actor: string,
  org: string | null,
  player: string,
  action: string,
  entry: string | null,
  body: Record<string, unknown>,
) {
  const raw = String(body.value ?? "")
    .trim()
    .replace(",", ".");
  const date = String(body.effective_date ?? "");
  if (
    action !== "delete" &&
    (!/^-?\d{1,2}(\.\d)?$/.test(raw) || !/^\d{4}-\d{2}-\d{2}$/.test(date))
  )
    return Response.json(
      {
        error: "Indique une date et un handicap avec une décimale au maximum.",
      },
      { status: 400 },
    );
  const result = await db.rpc("save_golf_handicap", {
    p_actor: actor,
    p_org: org,
    p_player: player,
    p_action: action,
    p_entry: entry,
    p_date: action === "delete" ? null : date,
    p_value: action === "delete" ? null : Number(raw),
    p_note:
      String(body.note ?? "")
        .trim()
        .slice(0, 500) || null,
  });
  if (result.error) {
    if (result.error.code === "23505")
      return Response.json(
        { error: "Une entrée existe déjà pour cette date." },
        { status: 409 },
      );
    if (result.error.code === "23514")
      return Response.json(
        { error: "Confirme d’abord l’AP dans la fiche du junior." },
        { status: 409 },
      );
    const failure = managerMutationError(result.error);
    return Response.json({ error: failure.error }, { status: failure.status });
  }
  return null;
}
