import { Suspense } from "react";
import TrainingPageSkeleton from "@/components/player/TrainingPageSkeleton";
import { resolveRoundId } from "../resolveRoundId";
import EditRoundClient from "./EditRoundClient";

type Props = { params: Promise<{ roundId: string }> };

async function ResolvedRound({ params }: Props) {
  const roundId = await resolveRoundId(params);
  return <EditRoundClient key={roundId} roundId={roundId} />;
}

export default function EditRoundWizardPage({ params }: Props) {
  return (
    <Suspense fallback={<TrainingPageSkeleton variant="form" label="…" />}>
      <ResolvedRound params={params} />
    </Suspense>
  );
}
