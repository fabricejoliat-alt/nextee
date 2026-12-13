import type { Level } from "./juniorPassport";

export type GolfStage = "learning" | Level | "ap";
export type ClubStages = Record<string, GolfStage>;

const labels = {
  fr: {
    learning: "En formation",
    Bronze: "Bronze",
    Argent: "Argent",
    Or: "Or",
    ap: "AP",
  },
  en: {
    learning: "In training",
    Bronze: "Bronze",
    Argent: "Silver",
    Or: "Gold",
    ap: "AP",
  },
  de: {
    learning: "In Ausbildung",
    Bronze: "Bronze",
    Argent: "Silber",
    Or: "Gold",
    ap: "Platzreife",
  },
  it: {
    learning: "In formazione",
    Bronze: "Bronzo",
    Argent: "Argento",
    Or: "Oro",
    ap: "AP",
  },
};

export function stageLabel(stage: GolfStage | null | undefined, locale = "fr") {
  return stage
    ? (labels[locale as keyof typeof labels] ?? labels.fr)[stage]
    : "";
}

// In a combined view, keep different clubs' achievements distinct.
export function clubStageLabel(
  stages: ClubStages | undefined,
  club: string,
  locale: string,
) {
  if (!stages) return "";
  if (club !== "all") return stageLabel(stages[club], locale);
  return [...new Set(Object.values(stages))]
    .map((stage) => stageLabel(stage, locale))
    .join(" · ");
}

export function stageTitle(locale: string) {
  return (
    (
      {
        fr: "Statut golf",
        en: "Golf status",
        de: "Golfstatus",
        it: "Livello di golf",
      } as Record<string, string>
    )[locale] ?? "Statut golf"
  );
}

export function f1TrainingNote(locale: string) {
  return (
    {
      fr: "Aussi pour les juniors avant leur premier handicap",
      en: "Also for juniors before their first handicap",
      de: "Auch für Junioren vor dem ersten Handicap",
      it: "Anche per i ragazzi prima del primo handicap",
    } as Record<string, string>
  )[locale];
}
