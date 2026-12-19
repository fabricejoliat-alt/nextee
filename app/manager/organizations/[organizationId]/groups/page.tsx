"use client";

import { useRouteIds } from "@/components/navigation/RouteIdsProvider";
import OrganizationGroupsBoard from "@/components/admin/organizations/OrganizationGroupsBoard";

export default function ManagerOrganizationGroupsPage() {
  const { organizationId } = useRouteIds();

  return <OrganizationGroupsBoard organizationId={organizationId} />;
}
