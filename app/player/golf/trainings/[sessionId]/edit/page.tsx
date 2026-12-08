import { connection } from "next/server";
import { Suspense } from "react";
import TrainingPageSkeleton from "@/components/player/TrainingPageSkeleton";
import PlayerTrainingEditClient from "./PlayerTrainingEditClient";

type RouteParams = { sessionId: string };

// Resolve request parameters before mounting the client: Cache Components can
// otherwise expose prerender placeholders through useParams on navigation.
async function ResolvedEdit({ params }: { params: Promise<RouteParams> }) {
  await connection();
  const { sessionId } = await params;
  return <PlayerTrainingEditClient sessionId={sessionId} />;
}

export default function PlayerTrainingEditPage({ params }: { params: Promise<RouteParams> }) {
  return (
    <Suspense fallback={<TrainingPageSkeleton variant="form" label="…" />}>
      <ResolvedEdit params={params} />
    </Suspense>
  );
}
