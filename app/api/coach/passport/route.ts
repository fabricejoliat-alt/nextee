import { requireCaller } from "@/app/api/messages/_lib";
import {
  requirePassportCoach,
  readPassports,
  failure,
  problem,
} from "@/app/api/validations/passport";
import {
  levels,
  skills,
  scoreRange,
  playingTest,
  type Skill,
  type Level,
} from "@/lib/juniorPassport";
import { uuidPattern } from "@/lib/server/organizationAccess";
import { bearerTokenFromRequest } from "@/app/api/player/access";

export async function POST(req: Request) {
  try {
    const { supabaseAdmin: db, callerId } = await requireCaller(
      bearerTokenFromRequest(req),
    );
    const { org, action, stage, level, skill, rows, confirmAP } =
      await req.json();
    if (
      !uuidPattern.test(org) ||
      !Array.isArray(rows) ||
      rows.length === 0 ||
      rows.length > 100 ||
      rows.some((row) => !row || !uuidPattern.test(row.player)) ||
      new Set(rows.map((r) => r.player)).size !== rows.length
    )
      throw problem("Sélection invalide.");
    if (!["stage", "start", "ap", "mark", "credit", "import"].includes(action))
      throw problem("Action inconnue.");
    if (
      ["mark", "credit", "import"].includes(action) &&
      !levels.includes(level)
    )
      throw problem("Niveau inconnu.");
    if (
      ["mark", "credit"].includes(action) &&
      !skills.some(([id]) => id === skill)
    )
      throw problem("Exercice inconnu.");
    if (confirmAP && (action !== "mark" || rows.length !== 1))
      throw problem("Sélection AP invalide.");
    for (const row of rows) {
      const manager = await requirePassportCoach(db, callerId, row.player, org);
      if ((action === "ap" || confirmAP) && !manager)
        throw problem(
          "La confirmation de l’AP revient au manager du club.",
          403,
        );
    }
    const passports = await readPassports(
      db,
      org,
      rows.map((r) => r.player),
    );
    if (passports.length !== rows.length)
      throw problem("Club ou junior introuvable.", 404);
    if (["stage", "start", "ap"].includes(action)) {
      const next =
        action === "stage" ? stage : action === "start" ? "learning" : "ap";
      if (
        rows.length !== 1 ||
        !["learning", ...levels, "ap"].includes(next) ||
        passports[0].status === "ap" ||
        (next === "ap" && action !== "ap")
      )
        throw problem("Statut verrouillé.", 403);
      const result = await db.rpc("set_junior_stage", {
        p_actor: callerId,
        p_org: org,
        p_player: rows[0].player,
        p_stage: next,
      });
      if (result.error)
        throw problem("Modification du statut impossible.", 409);
      return Response.json({ ok: true });
    }
    const stamp = new Date().toISOString();
    {
      if (passports.some((p) => p.status !== "learning"))
        throw problem("Ouvre d’abord le passeport de ce junior.");
      const profile = await db
        .from("profiles")
        .select("first_name,last_name")
        .eq("id", callerId)
        .single();
      if (profile.error) throw profile.error;
      const coach =
        [profile.data.first_name, profile.data.last_name]
          .filter(Boolean)
          .join(" ") || "Coach";
      const values = rows.flatMap((row) => {
        const base = {
          organization_id: org,
          player_id: row.player,
          coach_id: callerId,
          updated_at: stamp,
          credited_by: coach,
        };
        if (action === "credit")
          return [{ ...base, level, skill, passed: true, score: null }];
        if (action === "import")
          return levels.slice(0, levels.indexOf(level) + 1).flatMap((l) =>
            skills
              .filter(
                ([id]) =>
                  !passports
                    .find((p) => p.player === row.player)
                    ?.marks.some(
                      (m) => m.skill === id && m.level === l && m.passed,
                    ),
              )
              .map(([id]) => ({
                ...base,
                level: l,
                skill: id,
                passed: true,
                score: null,
              })),
          );
        const rowLevel = row.level ?? level;
        if (!levels.includes(rowLevel)) throw problem("Niveau inconnu.");
        if (skill === "course") {
          const result = playingTest(rowLevel, row.holes);
          if (!result) throw problem("Complète la carte de score du niveau.");
          return [
            { ...base, level: rowLevel, skill, ...result, holes: row.holes },
          ];
        }
        const range = scoreRange(rowLevel as Level, skill as Skill);
        if (
          range &&
          (!Number.isInteger(row.score) ||
            row.score < range.min ||
            row.score > range.max)
        )
          throw problem("Résultat hors limites.");
        if (!range && typeof row.passed !== "boolean")
          throw problem("Choisis le résultat.");
        return [
          {
            ...base,
            level: rowLevel,
            skill,
            score: range ? row.score : null,
            passed: range
              ? range.lower
                ? row.score <= range.target
                : row.score >= range.target
              : row.passed,
          },
        ];
      });
      if (!values.length) return Response.json({ ok: true });
      const res = confirmAP
        ? await db.rpc("junior_passport_finish", { p_mark: values[0] })
        : await db.from("junior_passport_marks").upsert(values, {
            onConflict: "organization_id,player_id,level,skill",
            ignoreDuplicates: false,
          });
      if (res.error) throw res.error;
    }
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
