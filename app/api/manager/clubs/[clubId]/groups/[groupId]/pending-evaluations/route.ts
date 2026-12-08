import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { coachEventEndMs } from "@/lib/coachCalendar";
import { managerPlanningPendingEvents } from "@/lib/managerPlanningEvaluation";
import { requireManagerClub } from "@/lib/server/managerAccess";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function GET(req: Request, { params }: { params: Promise<{ clubId: string; groupId: string }> }) {
  const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
  try {
    const { clubId, groupId } = await params;
    if (!uuid.test(clubId) || !uuid.test(groupId)) return reply({ error: "Invalid identifier" }, 400);
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const auth = await requireManagerClub(req, db, clubId);
    if (!auth.ok) return reply({ error: auth.error }, auth.status);

    const now = Date.now();
    const eventIds: string[] = [];
    for (let from = 0; ; from += 500) {
      const { data, error } = await db.from("club_events")
        .select("id,starts_at,ends_at,duration_minutes")
        .eq("club_id", clubId).eq("group_id", groupId).eq("requires_evaluation", true)
        .neq("status", "cancelled").lt("starts_at", new Date(now).toISOString())
        .order("id").range(from, from + 499);
      if (error) throw error;
      for (const event of data) if (coachEventEndMs(event) < now) eventIds.push(event.id);
      if (data.length < 500) break;
    }

    const pending = await managerPlanningPendingEvents(db, eventIds);
    return reply({ eventIds: [...pending] });
  } catch {
    return reply({ error: "Unable to load pending evaluations" }, 500);
  }
}
