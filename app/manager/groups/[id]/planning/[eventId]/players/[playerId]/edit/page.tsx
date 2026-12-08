import { Suspense } from "react";
import ManagerRouteLoading from "@/components/manager/ManagerRouteLoading";
import ManagerActivityPlayerEditClient from "./ManagerActivityPlayerEditClient";

type RouteProps = { params: Promise<{ id: string; eventId: string; playerId: string }> };

async function ResolvedPage({ params }: RouteProps) {
  return <ManagerActivityPlayerEditClient routeParams={await params} />;
}

export default function ManagerEventPlayerFeedbackEditPage(props: RouteProps) {
  return (
    <Suspense fallback={<ManagerRouteLoading />}>
      <ResolvedPage {...props} />
    </Suspense>
  );
}
