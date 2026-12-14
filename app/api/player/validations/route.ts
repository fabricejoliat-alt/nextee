import { playerUsesGolfSchool } from "@/lib/server/playerGolfSchool";
import { golfStage } from "@/lib/juniorPassport";
import { playerPassports, usesClassic } from "@/app/api/validations/passport";
import { requestedOrganizationId } from "@/lib/organizationPolicy";
import { NextResponse, type NextRequest } from "next/server";
import {
  loadValidationDashboard,
  resolveValidationPlayerAccess,
} from "@/app/api/validations/_lib";

export async function GET(req: NextRequest) {
  try {
    const accessToken = req.headers
      .get("authorization")
      ?.replace("Bearer ", "");
    if (!accessToken)
      return NextResponse.json({ error: "Missing token" }, { status: 401 });

    const childId = String(
      new URL(req.url).searchParams.get("child_id") ?? "",
    ).trim();
    const access = await resolveValidationPlayerAccess(
      accessToken,
      childId,
      "view",
      requestedOrganizationId(req.url),
    );
    const passports = await playerPassports(access);
    const classic = usesClassic(passports, access.organizationIds.length);
    const current =
      passports.find((p) => p.status === "ap") ??
      passports.find((p) => p.status === "learning") ??
      passports[0];
    const golfSchool = current ? current.status !== "ap" : await playerUsesGolfSchool(access.supabaseAdmin, access.effectivePlayerId, access.organizationIds);
    const stage = current ? golfStage(current) : undefined;
    const visible = passports.filter(
      (p) => p.status !== "ap" || p.marks.length,
    );
    if (!classic)
      return NextResponse.json({
        sections: [],
        passports: visible,
        classic,
        golfStage: stage,
        golfSchool,
        canPractice: !access.isParent && access.canRecordAttempts,
      });
    const dashboard = await loadValidationDashboard(
      access.supabaseAdmin,
      access.effectivePlayerId,
      access.viewerUserId,
      access.canRecordAttempts,
    );

    return NextResponse.json({
      ...dashboard,
      passports: visible,
      classic,
      golfStage: stage,
      golfSchool,
      canPractice: !access.isParent && access.canRecordAttempts,
    });
  } catch (error: unknown) {
    const status =
      typeof error === "object" && error && "status" in error
        ? Number((error as { status?: number }).status ?? 500)
        : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error" },
      { status },
    );
  }
}
