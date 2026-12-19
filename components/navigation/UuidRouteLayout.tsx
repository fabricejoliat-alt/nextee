import { Suspense, type ReactNode } from "react";
import { requestRouteIds } from "@/lib/server/requestRouteIds";
import { RouteIdsLoading, RouteIdsProvider } from "./RouteIdsProvider";

type Props = { params: Promise<Record<string, string>>; children: ReactNode };

async function ResolvedRoute({ params, children }: Props) {
  const ids = await requestRouteIds(params);
  return <RouteIdsProvider key={Object.values(ids).join("/")} ids={ids}>{children}</RouteIdsProvider>;
}

export default function UuidRouteLayout(props: Props) {
  return (
    <Suspense fallback={<RouteIdsLoading />}>
      <ResolvedRoute {...props} />
    </Suspense>
  );
}
