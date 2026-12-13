import { Suspense } from "react";
import TrainingPageSkeleton from "@/components/player/TrainingPageSkeleton";
import { resolveRoundId } from "../resolveRoundId";
import ScorecardClient from "./ScorecardClient";

type Props = { params: Promise<{ roundId: string }> };

async function ResolvedRound({ params }: Props) {
  const roundId = await resolveRoundId(params);
  return <ScorecardClient key={roundId} roundId={roundId} />;
}

export default function ScorecardPage({ params }: Props) {
  return (
    <Suspense fallback={<TrainingPageSkeleton variant="detail" label="…" />}>
      <ResolvedRound params={params} />
    </Suspense>
  );
}
