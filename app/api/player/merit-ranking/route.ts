import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { bearerTokenFromRequest, playerAccessErrorStatus, resolveAuthenticatedPlayerAccess } from "@/app/api/player/access";

import { readAllRows } from "@/lib/server/paginatedRead";

export async function GET(req: NextRequest) {
  try {
    const url=new URL(req.url), organizationId=url.searchParams.get("organization_id")??"";
    const from=url.searchParams.get("from")??"", to=url.searchParams.get("to")??"";
    if(!organizationId || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from>to)
      return NextResponse.json({error:"Invalid range"},{status:400});
    const token=bearerTokenFromRequest(req);
    await resolveAuthenticatedPlayerAccess({accessToken:token, requestedPlayerId:url.searchParams.get("child_id"), requestedOrganizationId:organizationId,mode:"view"});
    // Retain the ranking RPC's own caller and legal-access checks.
    const caller=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth:{persistSession:false},global:{headers:{Authorization:`Bearer ${token}`}},
    });
    const rows = await readAllRows((start, end) => caller.rpc("om_ranking_snapshot", {
      p_org_id: organizationId, p_from: from, p_as_of: to,
    }).order("rank_net").order("player_id").range(start, end));
    return NextResponse.json({ rows }, { headers: { "Cache-Control": "private, no-store" } });
  }catch(error){return NextResponse.json({error:"Unable to load ranking"},{status:playerAccessErrorStatus(error),headers:{"Cache-Control":"private, no-store"}});}
}
