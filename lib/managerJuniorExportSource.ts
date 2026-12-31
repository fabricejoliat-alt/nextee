import type { ExportSource, ExportGroup } from "./managerJuniorExport.ts";

type Roster = {
  organization: { id: string; org_type: string };
  groups: ExportGroup[];
  roster: { status: string; player_id: string }[];
};

export async function loadJuniorSource(
  scope: { clubId: string; seasonId: string; academy?: boolean },
  token: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
): Promise<ExportSource> {
  const { clubId, seasonId, academy } = scope;
  if (!clubId || !token) throw new Error("Unauthorized");
  const id = encodeURIComponent(clubId),
    base = "/api/manager/clubs/" + id;
  async function read<T>(path: string): Promise<T> {
    const response = await request(path, { cache: "no-store", headers: { Authorization: "Bearer " + token }, signal });
    if (!response.ok) throw new Error("Directory unavailable");
    return response.json();
  }
  const [{ members, playerFields }, guardians, { records }, roster] = await Promise.all([
    read<Pick<ExportSource, "members" | "playerFields">>(base + "/members"),
    read<ExportSource["guardians"]>(base + "/guardians"),
    seasonId
      ? read<Pick<ExportSource, "records">>(base + "/seasons/" + encodeURIComponent(seasonId) + "/records")
      : { records: [] },
    read<Roster>("/api/manager/organizations/" + id + "/roster"),
  ]);
  if (
    roster.organization.id !== clubId ||
    (roster.organization.org_type === "academy") !== Boolean(academy) ||
    ![members, playerFields, guardians.all_links, guardians.parents, records, roster.groups, roster.roster].every(
      Array.isArray,
    )
  )
    throw new Error("Invalid directory");
  return {
    clubId,
    seasonId,
    members,
    playerFields,
    records,
    guardians,
    groups: roster.groups,
    academyActiveIds: academy
      ? roster.roster.filter((row) => row.status === "active").map((row) => row.player_id)
      : undefined,
  };
}
