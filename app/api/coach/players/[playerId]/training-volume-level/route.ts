import { localizeTrainingVolumeMotivation } from "@/lib/i18n/trainingVolumeMotivation";
import { objectiveForMonth, pickTrainingVolumeTarget } from "@/lib/trainingVolumeReference";
import { resolveCoachPlayerAccess } from "@/app/api/coach/players/_access";
import { NextResponse, type NextRequest } from "next/server";
import { requireCaller } from "@/app/api/messages/_lib";

type TrainingVolumeTargetRow = {
  level_label: string;
  ftem_code: string;
  motivation_text?: string | null;
  handicap_min: number | null;
  handicap_max: number | null;
  minutes_offseason: number;
  minutes_inseason: number;
};

function parseMonthArray(values: unknown): number[] {
  if (!Array.isArray(values)) return [];
  const uniq = new Set<number>();
  for (const v of values) {
    const n = Number(v);
    if (!Number.isInteger(n)) continue;
    if (n < 1 || n > 12) continue;
    uniq.add(n);
  }
  return Array.from(uniq);
}

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ playerId: string }> }
) {
  try {
    const accessToken = req.headers.get("authorization")?.replace("Bearer ", "");
    if (!accessToken) return NextResponse.json({ error: "Missing token" }, { status: 401 });
    const { playerId } = await ctx.params;
    if (!playerId) return NextResponse.json({ error: "Missing playerId" }, { status: 400 });
    const requestedOrganizationId = String(req.nextUrl.searchParams.get("organization_id") ?? "").trim();

    const { supabaseAdmin, callerId } = await requireCaller(accessToken);

    const contextOrganization = String(req.nextUrl.searchParams.get("organization_id") ?? "").trim();
    const access = await resolveCoachPlayerAccess(supabaseAdmin,callerId,playerId,contextOrganization);
    const sharedClubIds = access.sharedClubIds;
    if (!sharedClubIds.length) return NextResponse.json({error:"Forbidden"},{status:403});
    const profileRes = await supabaseAdmin.from("profiles").select("handicap").eq("id", playerId).maybeSingle();
    if (profileRes.error) throw profileRes.error;

    const handicap = (profileRes.data as any)?.handicap;
    const nowMonth = new Date().getMonth() + 1;

    const scopedClubIds = requestedOrganizationId ? [requestedOrganizationId] : sharedClubIds;

    const perClub = await Promise.all(
      scopedClubIds.map(async (clubId) => {
        const [settingsRes, targetsRes] = await Promise.all([
          supabaseAdmin
            .from("training_volume_settings")
            .select("season_months,offseason_months")
            .eq("organization_id", clubId)
            .maybeSingle(),
          supabaseAdmin
            .from("training_volume_targets")
            .select("ftem_code,level_label,motivation_text,handicap_min,handicap_max,minutes_offseason,minutes_inseason,sort_order")
            .eq("organization_id", clubId)
            .order("sort_order", { ascending: true }),
        ]);
        if (settingsRes.error || targetsRes.error) return null;
        const rows = (targetsRes.data ?? []) as TrainingVolumeTargetRow[];
        const seasonMonths = parseMonthArray((settingsRes.data as any)?.season_months);
        const offseasonMonths = parseMonthArray((settingsRes.data as any)?.offseason_months);
        const target = pickTrainingVolumeTarget(typeof handicap === "number" ? handicap : null, rows);
        const objective = objectiveForMonth(target, seasonMonths, offseasonMonths, nowMonth);
        return { target, objective, organization_id: clubId };
      })
    );

    const best = perClub
      .filter((x): x is { target: TrainingVolumeTargetRow | null; objective: number; organization_id: string } => Boolean(x))
      .sort((a, b) => b.objective - a.objective)[0];

    return NextResponse.json({
      organization_id: best?.organization_id ?? null,
      level_label: best?.target?.level_label ?? null,
      objective_minutes: best?.objective ?? null,
      motivation_text: localizeTrainingVolumeMotivation("fr", best?.target?.ftem_code, best?.target?.motivation_text),
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "Server error" }, { status: 500 });
  }
}
