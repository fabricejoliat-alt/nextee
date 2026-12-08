import type { SupabaseClient } from "@supabase/supabase-js";
import { managerRecordedEvaluationEvents } from "./managerEvaluationProgress";

async function evaluationRows(query: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
  const rows: { event_id: string }[] = [];
  for (let from = 0; ; from += 500) {
    const result = await query(from, from + 499);
    if (result.error) throw new Error(result.error.message);
    rows.push(...(result.data ?? []) as { event_id: string }[]);
    if ((result.data?.length ?? 0) < 500) return rows;
  }
}
/** An activity leaves the Manager queue once any coach assessment is saved. */
export async function managerPlanningPendingEvents(db: SupabaseClient, eventIds: string[]) {
  const pending = new Set<string>();
  for (let from = 0; from < eventIds.length; from += 150) {
    const ids = eventIds.slice(from, from + 150);
    const [feedback, responses] = await Promise.all([
      evaluationRows((a, b) => db.from("club_event_coach_feedback").select("event_id").in("event_id", ids).order("event_id").order("player_id").order("coach_id").range(a, b)),
      evaluationRows((a, b) => db.from("club_event_evaluation_responses").select("event_id").in("event_id", ids).eq("respondent_role", "coach").order("event_id").order("id").range(a, b)),
    ]);
    const recorded = managerRecordedEvaluationEvents(ids, feedback, responses);
    for (const id of ids) if (!recorded.has(id)) pending.add(id);
  }
  return pending;
}
