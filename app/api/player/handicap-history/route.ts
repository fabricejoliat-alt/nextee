import { readGolfStages } from "@/lib/server/golfStages";
import {saveHandicap} from "@/lib/server/saveHandicap";
import { NextResponse, type NextRequest } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type HandicapHistoryRow = {
  id: string;
  user_id: string;
  effective_date: string;
  value: number;
  note: string | null;
  source: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

function mustEnv(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

async function requireUser(req: NextRequest, supabaseAdmin: SupabaseClient) {
  const accessToken = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!accessToken) return { ok: false as const, status: 401, error: "Missing token" };
  const { data, error } = await supabaseAdmin.auth.getUser(accessToken);
  if (error || !data.user) return { ok: false as const, status: 401, error: "Invalid token" };
  return { ok: true as const, userId: data.user.id };
}

async function listEntries(supabaseAdmin: SupabaseClient, userId: string) {
  const { data, error } = await supabaseAdmin
    .from("player_handicap_history")
    .select("id,user_id,effective_date,value,note,source,created_by,created_at,updated_at")
    .eq("user_id", userId)
    .order("effective_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as HandicapHistoryRow[];
}

export async function GET(req: NextRequest) {
  try {
    const supabaseAdmin = createClient(mustEnv("NEXT_PUBLIC_SUPABASE_URL"), mustEnv("SUPABASE_SERVICE_ROLE_KEY"));
    const auth = await requireUser(req, supabaseAdmin);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const entries = await listEntries(supabaseAdmin, auth.userId);
    const profile=await supabaseAdmin.from("profiles").select("handicap").eq("id",auth.userId).single();
    if(profile.error) throw profile.error;
    let golfStages;
    if (profile.data.handicap == null) {
      const memberships = await supabaseAdmin.from("club_members").select("club_id")
        .eq("user_id", auth.userId).eq("role", "player").eq("is_active", true);
      if (memberships.error) throw memberships.error;
      const stages = await readGolfStages(supabaseAdmin, (memberships.data ?? []).map(row =>
        ({ org: row.club_id, player: auth.userId, handicap: null })));
      golfStages = stages.get(auth.userId);
    }
    return NextResponse.json({ entries, golfStages, current_handicap:profile.data.handicap, can_edit:profile.data.handicap!=null });
  } catch (error: unknown) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabaseAdmin = createClient(mustEnv("NEXT_PUBLIC_SUPABASE_URL"), mustEnv("SUPABASE_SERVICE_ROLE_KEY"));
    const auth = await requireUser(req, supabaseAdmin);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const body = await req.json().catch(() => ({}));
    const failure=await saveHandicap(supabaseAdmin,auth.userId,null,auth.userId,"create",null,body);
    if(failure)return failure;
    const entries = await listEntries(supabaseAdmin, auth.userId);
    return NextResponse.json({ ok: true, entries });
  } catch (error: unknown) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Server error" }, { status: 500 });
  }
}
