import { redirect } from "next/navigation";
import { requestRouteIds } from "@/lib/server/requestRouteIds";

export default async function ManagerOrganizationGroupNewPage({ params }: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await requestRouteIds(params);
  redirect(`/manager/groups/new?organizationId=${organizationId}`);
}
