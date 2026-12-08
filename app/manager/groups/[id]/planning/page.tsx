import { Suspense } from "react";
import ManagerRouteLoading from "@/components/manager/ManagerRouteLoading";
import ManagerGroupPlanningClient from "./ManagerGroupPlanningClient";

type RouteProps = { params: Promise<{ id: string }> };

async function ResolvedPage({ params }: RouteProps) {
  return <ManagerGroupPlanningClient routeParams={await params} />;
}

export default function CoachGroupPlanningPage(props: RouteProps) {
  return (
    <Suspense fallback={<ManagerRouteLoading />}>
      <ResolvedPage {...props} />
    </Suspense>
  );
}
