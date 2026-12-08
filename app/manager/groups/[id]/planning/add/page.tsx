import { Suspense } from "react";
import ManagerRouteLoading from "@/components/manager/ManagerRouteLoading";
import ManagerActivityCreateClient from "./ManagerActivityCreateClient";

type RouteProps = { params: Promise<{ id: string }> };

async function ResolvedPage({ params }: RouteProps) {
  return <ManagerActivityCreateClient routeParams={await params} />;
}

export default function ManagerGroupActivityCreatePage(props: RouteProps) {
  return (
    <Suspense fallback={<ManagerRouteLoading />}>
      <ResolvedPage {...props} />
    </Suspense>
  );
}
