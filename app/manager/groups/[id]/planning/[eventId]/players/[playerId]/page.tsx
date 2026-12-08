import { Suspense } from "react";
import ManagerRouteLoading from "@/components/manager/ManagerRouteLoading";
import ManagerActivityPlayerClient from "./ManagerActivityPlayerClient";

type RouteProps = { params: Promise<{ id: string; eventId: string; playerId: string }> };

async function ResolvedPage({ params }: RouteProps) {
  return <ManagerActivityPlayerClient routeParams={await params} />;
}

export default function ManagerEventPlayerDetailPage(props: RouteProps) {
  return (
    <Suspense fallback={<ManagerRouteLoading />}>
      <ResolvedPage {...props} />
    </Suspense>
  );
}
