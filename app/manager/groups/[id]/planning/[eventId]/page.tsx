import { Suspense } from "react";
import ManagerRouteLoading from "@/components/manager/ManagerRouteLoading";
import ManagerActivityDetailClient from "./ManagerActivityDetailClient";

type RouteProps = { params: Promise<{ id: string; eventId: string }> };

async function ResolvedPage({ params }: RouteProps) {
  return <ManagerActivityDetailClient routeParams={await params} />;
}

export default function CoachEventDetailPage(props: RouteProps) {
  return (
    <Suspense fallback={<ManagerRouteLoading />}>
      <ResolvedPage {...props} />
    </Suspense>
  );
}
