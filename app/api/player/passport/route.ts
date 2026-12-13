import { resolveValidationPlayerAccess } from "@/app/api/validations/_lib";
import { bearerTokenFromRequest } from "@/app/api/player/access";
import {
  failure,
  problem,
  readPassports,
} from "@/app/api/validations/passport";
import { levels, skills } from "@/lib/juniorPassport";

export async function POST(req: Request) {
  try {
    const { org, skill, level } = await req.json();
    if (
      typeof org !== "string" ||
      !org ||
      !levels.includes(level) ||
      !skills.some(([s]) => s === skill)
    )
      throw problem("Exercice inconnu.");
    const access = await resolveValidationPlayerAccess(
      bearerTokenFromRequest(req),
      "",
      "edit",
      org,
    );
    const [p] = await readPassports(access.supabaseAdmin, org, [
      access.effectivePlayerId,
    ]);
    if (access.isParent || p?.status !== "learning")
      throw problem("Accès refusé.", 403);
    const result = await access.supabaseAdmin
      .from("junior_passport_practice")
      .upsert(
        { organization_id: org, player_id: p.player, level, skill },
        {
          onConflict: "organization_id,player_id,level,skill",
          ignoreDuplicates: true,
        },
      );
    if (result.error) throw result.error;
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
