import { Suspense } from "react";
import ManagerRouteLoading from "@/components/manager/ManagerRouteLoading";
import ManagerGroupClient from "./ManagerGroupClient";

type RouteProps = { params: Promise<{ id: string }> };

async function ResolvedPage({ params }: RouteProps) {
  return <ManagerGroupClient routeParams={await params} />;
}

export default function CoachGroupEditPage(props: RouteProps) {
  return (
    <Suspense fallback={<ManagerRouteLoading />}>
      <ResolvedPage {...props} />
    </Suspense>
  );
}
