"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useI18n } from "@/components/i18n/AppI18nProvider";
import { CompactLoadingBlock } from "@/components/ui/LoadingBlocks";

type RouteIds = Readonly<Record<string, string>>;
const RouteIdsContext = createContext<RouteIds | null>(null);

export function RouteIdsProvider({ ids, children }: { ids: RouteIds; children: ReactNode }) {
  return <RouteIdsContext.Provider value={ids}>{children}</RouteIdsContext.Provider>;
}

export function useRouteIds() {
  const ids = useContext(RouteIdsContext);
  if (!ids) throw new Error("useRouteIds requires a UuidRouteLayout");
  return ids;
}

export function RouteIdsLoading() {
  const { t } = useI18n();
  return <CompactLoadingBlock label={t("common.loading")} />;
}
