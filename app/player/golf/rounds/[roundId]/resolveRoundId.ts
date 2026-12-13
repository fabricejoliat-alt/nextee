import { connection } from "next/server";

export async function resolveRoundId(params: Promise<{ roundId: string }>) {
  // With Cache Components, the dynamic segment is concrete only at request time.
  await connection();
  const { roundId } = await params;
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(roundId) ? roundId : "";
}
