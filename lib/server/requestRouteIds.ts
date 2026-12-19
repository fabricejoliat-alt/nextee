import { notFound } from "next/navigation";
import { connection } from "next/server";
import { isUuidRouteId } from "@/lib/routeParams";

export async function requestRouteIds<T extends Record<string, string>>(params: Promise<T>): Promise<T> {
  // Cache Components can supply placeholders until a request is available.
  await connection();
  const ids = await params;
  if (!Object.values(ids).every(isUuidRouteId)) notFound();
  return ids;
}
