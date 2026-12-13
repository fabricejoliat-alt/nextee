import { readPassports, usesClassic } from "@/app/api/validations/passport";
import { requestedOrganizationId } from "@/lib/organizationPolicy";
import { NextResponse, type NextRequest } from "next/server";
import { requireCaller } from "@/app/api/messages/_lib";
import { resolveCoachPlayerAccess } from "@/app/api/coach/players/_access";
import { loadValidationDashboard } from "@/app/api/validations/_lib";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ playerId: string }> }
) {
  try {
    const accessToken = req.headers.get("authorization")?.replace("Bearer ", "");
    if (!accessToken) return NextResponse.json({ error: "Missing token" }, { status: 401 });

    const { playerId } = await ctx.params;
    if (!playerId) return NextResponse.json({ error: "Missing playerId" }, { status: 400 });

    const { supabaseAdmin, callerId } = await requireCaller(accessToken);
    const access = await resolveCoachPlayerAccess(supabaseAdmin, callerId, playerId,requestedOrganizationId(req.url));
    if (access.sharedClubIds.length === 0) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const authorized=await Promise.all(access.sensitiveClubIds.map(async org=>{
      const r=await supabaseAdmin.rpc("organization_player_authorized",{p_org:org,p_player:playerId});
      if(r.error) throw r.error;
      return r.data===true ? org : null;
    }));
    const orgs=authorized.filter((id):id is string=>!!id);
    if(!orgs.length) return NextResponse.json({error:"Forbidden"},{status:403});
    const passports=(await Promise.all(orgs.map(org=>readPassports(supabaseAdmin,org,[playerId])))).flat();
    const classic=usesClassic(passports,orgs.length);
    if(!classic) return NextResponse.json({effective_player_id:playerId,sections:[],classic,passports});
    const dashboard = await loadValidationDashboard(
      supabaseAdmin,
      playerId,
      callerId,
      false
    );

    return NextResponse.json({...dashboard,classic,passports:passports.filter(p=>p.marks.length)});
  } catch (error: unknown) {
    const status =
      typeof error === "object" && error && "status" in error
        ? Number((error as { status?: number }).status ?? 500)
        : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Server error" }, { status });
  }
}
