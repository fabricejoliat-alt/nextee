import { redirect } from "next/navigation";
import { requestRouteIds } from "@/lib/server/requestRouteIds";

type Props = {
  params: Promise<{ id: string; eventId: string }>;
  searchParams: Promise<{ organization_id?: string }>;
};

export default async function CoachActivityParticipantsPage({ params, searchParams }: Props) {
  const { id, eventId } = await requestRouteIds(params);
  const { organization_id } = await searchParams;
  const query = organization_id ? `?organization_id=${encodeURIComponent(organization_id)}` : "";
  redirect(`/coach/groups/${id}/planning/${eventId}${query}#expected-players`);
}
