import { connection } from "next/server";
import { Suspense } from "react";
import { isUuidRouteId } from "@/lib/routeParams";
import MarketplaceDetailClient, { MarketplaceDetailLoading } from "./MarketplaceDetailClient";

type Props = { params: Promise<{ itemId: string }> };

async function ResolvedMarketplaceDetail({ params }: Props) {
  await connection();
  const { itemId } = await params;
  return <MarketplaceDetailClient key={itemId} itemId={isUuidRouteId(itemId) ? itemId : null} />;
}

export default function MarketplaceDetailPage({ params }: Props) {
  return (
    <Suspense fallback={<MarketplaceDetailLoading />}>
      <ResolvedMarketplaceDetail params={params} />
    </Suspense>
  );
}
