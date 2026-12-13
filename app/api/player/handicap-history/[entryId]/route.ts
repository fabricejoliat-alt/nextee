import {saveHandicap} from "@/lib/server/saveHandicap";
import { NextResponse, type NextRequest } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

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
  return data ?? [];
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ entryId: string }> }) {
  try {
    const supabaseAdmin = createClient(mustEnv("NEXT_PUBLIC_SUPABASE_URL"), mustEnv("SUPABASE_SERVICE_ROLE_KEY"));
    const auth = await requireUser(req, supabaseAdmin);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const params = await context.params;
    const entryId = String(params.entryId ?? "").trim();
    if (!entryId) return NextResponse.json({ error: "Entrée introuvable." }, { status: 404 });

    const body = await req.json().catch(()=>({}));
    const failure=await saveHandicap(supabaseAdmin,auth.userId,null,auth.userId,"edit",entryId,body);
    if(failure)return failure;
    const entries = await listEntries(supabaseAdmin, auth.userId);
    return NextResponse.json({ ok: true, entries });
  } catch (error: unknown) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Server error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ entryId: string }> }) {
  try {
    const supabaseAdmin = createClient(mustEnv("NEXT_PUBLIC_SUPABASE_URL"), mustEnv("SUPABASE_SERVICE_ROLE_KEY"));
    const auth = await requireUser(req, supabaseAdmin);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const params = await context.params;
    const entryId = String(params.entryId ?? "").trim();
    if (!entryId) return NextResponse.json({ error: "Entrée introuvable." }, { status: 404 });

    const body = {};
    const failure=await saveHandicap(supabaseAdmin,auth.userId,null,auth.userId,"delete",entryId,body);
    if(failure)return failure;
    const entries = await listEntries(supabaseAdmin, auth.userId);
    return NextResponse.json({ ok: true, entries });
  } catch (error: unknown) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Server error" }, { status: 500 });
  }
}
