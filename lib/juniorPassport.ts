export const levels = ["Bronze", "Argent", "Or"] as const;
export type Level = (typeof levels)[number];
export const skills = [
  ["putting", "Putting", "Technique"],
  ["chip", "Chipping", "Technique"],
  ["pitch", "Pitching", "Technique"],
  ["bunker", "Bunker", "Technique"],
  ["long", "Long jeu", "Technique"],
  ["rules", "Règles et comportement", "Sur le terrain"],
  ["course", "Sur le parcours", "Sur le terrain"],
  ["balance", "Équilibre", "Condition physique"],
  ["rope", "Saut à la corde", "Condition physique"],
  ["throw", "Lancer", "Condition physique"],
  ["core", "Renforcement du tronc", "Condition physique"],
] as const;
export type Skill = (typeof skills)[number][0];
const instructions: Record<Skill, readonly [string, string, string]> = {
  putting: ["24", "22", "20"].map(
    (limit) =>
      `Parcours 9 trous avec une balle. Joue trois fois à 3 m, trois fois à 6 m et trois fois à 9 m. Termine en ${limit} coups ou moins.`,
  ) as [string, string, string],
  chip: [
    "Place la balle à 8–10 m du trou et à 2 m du bord du green. Avec deux baguettes, délimite la zone entre environ 7 m avant le trou et 5 m après. Fais-y arrêter au moins 3 balles sur 6.",
    "Depuis 8 à 10 m du trou, arrête au moins 3 de tes 6 balles dans un cercle de 2 m de rayon.",
    "Depuis 12 à 15 m du trou, arrête au moins 3 de tes 6 balles dans un cercle de 2 m de rayon.",
  ],
  pitch: [
    "Place un obstacle de 1 m de haut à 3 m de toi. Fais passer au moins 2 balles sur 6 par-dessus.",
    "Place-toi à 8 à 10 m du cercle. Fais atterrir au moins 2 balles sur 6 dans la cible de 3 m de rayon.",
    "Place-toi à 15 à 18 m du trou. Fais atterrir au moins 2 balles sur 6 dans le cercle de 3 m de rayon.",
  ],
  bunker: [
    "Sors au moins 2 balles sur 6 du sable.",
    "Fais atterrir au moins 2 balles sur 6 sur le green.",
    "Fais rester au moins 2 balles sur 6 sur le green.",
  ].map((s) => "Dans un bunker plat, place-toi à 10 m du trou. " + s) as [
    string,
    string,
    string,
  ],
  long: [
    "Avec un bois ou un fer long sur tee, fais voler au moins 3 balles sur 6 à 30 m ou plus.",
    "Avec un fer moyen sans tee, fais voler au moins 3 balles sur 6 à 40 m ou plus.",
    "Avec un fer moyen ou un bois sans tee, fais voler au moins 3 balles sur 6 à 50 m ou plus dans un couloir de 20 m de large.",
  ],
  rules: [
    "Explique au coach quand crier FORE, comment jouer ta balle où elle repose, réparer le terrain, ratisser le bunker et avancer avec ton matériel.",
    "Avec ton coach, nomme les zones du terrain, explique les piquets, identifie ta balle et une balle provisoire, puis remplis une carte de score.",
    "Explique les formes de jeu, les obstructions et la balle injouable. Montre comment tenir le rythme, te comporter sur le parcours et remplir ta carte.",
  ],
  course: [
    "Joue un par 3 (40–60 m), un par 4 (70–100 m) et un par 5 (110–150 m).",
    "Joue deux par 3 (60–100 m), deux par 4 (130–180 m) et deux par 5 (220–260 m).",
    "Joue 9 trous. Distances des par 3, 4 et 5 : 100–140 m, 200–250 m et 320–380 m.",
  ].map(
    (s) =>
      s +
      " En stroke play, termine avec une moyenne de double bogey ou mieux. Distances mesurées au milieu du green.",
  ) as [string, string, string],
  balance: [
    "Tiens 30 secondes sur le pied gauche puis 30 secondes sur le droit.",
    "Sur un coussin d’équilibre, tiens au moins 30 secondes sur chaque pied.",
    "Sur un coussin d’équilibre, tiens 30 secondes sur chaque pied en variant la position de la jambe libre, pliée devant puis tendue derrière.",
  ],
  rope: [
    "Enchaîne au moins 20 sauts à la corde sans arrêt.",
    "Réalise au moins 60 tours en une minute.",
    "Choisis cinq façons de sauter. Enchaîne une minute de chaque façon pendant cinq minutes sans pause.",
  ],
  throw: [
    "Lance par-dessus la tête à 7 m. Fais cinq lancers de chaque main.",
    "Lance par-dessus la tête cinq balles de chaque main. Vise 15 m avec ta main forte et 10 m avec l’autre.",
    "Avec un ballon multisport, choisis trois façons de lancer et fais cinq lancers de chaque façon.",
  ],
  core: [
    "Allonge-toi, les bras dans le prolongement de la tête. Roule cinq fois de chaque côté en gardant bras et jambes en l’air.",
    "Sur le dos, touche alternativement le genou opposé avec le coude pendant 30 secondes. Enchaîne sur le ventre avec 30 secondes de battements des bras et des jambes.",
    "Effectue trois exercices différents pour le dos, les abdominaux et les côtés ou rotations. Réalise 20 répétitions de qualité pour chacun.",
  ],
};
export function instruction(level: Level, skill: Skill) {
  return instructions[skill][levels.indexOf(level)];
}
export type Mark = {
  level: Level;
  skill: Skill;
  passed: boolean;
  score: number | null;
  holes?: Hole[];
  credited_by: string;
  updated_at: string;
};
export type Passport = {
  org: string;
  club: string;
  player: string;
  name: string;
  status: "unknown" | "learning" | "ap";
  marks: Mark[];
  medal?: Level;
  apDate?: string;
  manager?: boolean;
  practiced?: string[];
};
type SkillResult = Pick<Mark, "level" | "skill" | "passed">;
export function earned(marks: SkillResult[], level: Level, medal?: Level) {
  return levels
    .slice(0, levels.indexOf(level) + 1)
    .every(
      (stage) =>
        (medal && levels.indexOf(stage) <= levels.indexOf(medal)) ||
        skills.every(([id]) =>
          marks.some((m) => m.level === stage && m.skill === id && m.passed),
        ),
    );
}
export function activeLevel(marks: Mark[], medal?: Level): Level {
  return levels.find((level) => !earned(marks, level, medal)) ?? "Or";
}
export function scoreRange(level: Level, skill: Skill) {
  if (skill === "putting")
    return {
      min: 9,
      max: 999,
      target: [24, 22, 20][levels.indexOf(level)],
      lower: true,
    };
  if (["chip", "pitch", "bunker", "long"].includes(skill))
    return {
      min: 0,
      max: 6,
      target: skill === "chip" || skill === "long" ? 3 : 2,
      lower: false,
    };
  return null;
}

export type Hole = { par: number; strokes: number };
export function playingTest(level: Level, holes: Hole[]) {
  const count = (levels.indexOf(level) + 1) * 3;
  if (
    !Array.isArray(holes) ||
    holes.length !== count ||
    holes.some(
      (h) =>
        !h ||
        ![3, 4, 5].includes(h.par) ||
        !Number.isInteger(h.strokes) ||
        h.strokes < 1 ||
        h.strokes > 99,
    )
  )
    return null;
  if (
    level !== "Or" &&
    [3, 4, 5].some(
      (par) => holes.filter((h) => h.par === par).length !== count / 3,
    )
  )
    return null;
  const total = holes.reduce((n, h) => n + h.strokes, 0);
  return {
    score: total,
    passed: total <= holes.reduce((n, h) => n + h.par + 2, 0),
  };
}
export function photo(level: Level, skill: Skill) {
  return (
    "/junior-passport/" +
    (level === "Bronze" ? "" : level.toLowerCase() + "-") +
    skill +
    ".jpg"
  );
}

export const ruleSituations: Record<
  Level,
  { question: string; choices: [string, string]; answer: number; tip: string }
> = {
  Bronze: {
    question: "Ta balle se dirige vers des personnes. Que cries-tu ?",
    choices: ["Balle !", "FORE !"],
    answer: 1,
    tip: "Crie FORE immédiatement pour avertir les personnes exposées.",
  },
  Argent: {
    question:
      "Tu joues une seconde balle à titre provisoire. Quand l’annonces-tu ?",
    choices: ["Avant de la jouer", "En arrivant près du green"],
    answer: 0,
    tip: "Annonce que tu joues une balle provisoire avant de faire le coup.",
  },
  Or: {
    question: "Comment garder un bon rythme sur le parcours ?",
    choices: [
      "Attendre son tour pour choisir son club",
      "Préparer son coup pendant que les autres jouent, en sécurité",
    ],
    answer: 1,
    tip: "Prépare ton coup en avance tout en respectant les autres joueurs.",
  },
};

export function golfStage(p: Pick<Passport, "status" | "medal"> & { marks: SkillResult[] }) {
  if (p.status === "ap") return "ap";
  return (
    [...levels].reverse().find((level) => earned(p.marks, level, p.medal)) ??
    "learning"
  );
}

// Only a manager may recognise a previously awarded medal. Coaches work on
// the next unfinished level, including when a group spans several levels.
export function workshopLevel(p: Passport): Level | null {
  if (p.status !== "learning") return null;
  return levels.find((level) => !earned(p.marks, level, p.medal)) ?? null;
}

export function exerciseCard(level: Level, skill: Skill) {
  const index = levels.indexOf(level);
  const target = scoreRange(level, skill)?.target;
  switch (skill) {
    case "putting":
      return {
        caption: `9 trous · ${target} coups max`,
        description: "Trois putts de départ à 3 m, à 6 m et à 9 m",
      };
    case "chip":
      return {
        caption: `${target} sur 6 dans la zone`,
        description: [
          "Entre les baguettes à 8–10 m",
          "Cercle de 2 m de rayon à 8–10 m",
          "Cercle de 2 m de rayon à 12–15 m",
        ][index],
      };
    case "pitch":
      return {
        caption: `${target} sur 6 ${index ? "dans la cible" : "au-dessus"}`,
        description: [
          "Franchir un obstacle de 1 m",
          "Cible de 3 m de rayon à 8–10 m",
          "Cible de 3 m de rayon à 15–18 m",
        ][index],
      };
    case "bunker":
      return {
        caption: `${target} balles sur 6`,
        description: [
          "Sortir du sable",
          "Atterrir sur le green",
          "Rester sur le green",
        ][index],
      };
    case "long":
      return {
        caption: `${target} sur 6 · ${[30, 40, 50][index]} m min`,
        description: [
          "Bois ou fer long sur tee",
          "Fer moyen sans tee",
          "Couloir de 20 m sans tee",
        ][index],
      };
    case "rules":
      return {
        caption: [
          "Sécurité et étiquette",
          "Zones et marquage",
          "Situations de jeu",
        ][index],
        description: [
          "Alerter et prendre soin du terrain",
          "Reconnaître les zones et identifier sa balle",
          "Gérer les obstacles et le rythme de jeu",
        ][index],
      };
    case "course":
      return {
        caption: `${(index + 1) * 3} trous · Stroke play`,
        description: "Double bogey ou mieux en moyenne",
      };
    case "balance":
      return {
        caption: "30 s par pied",
        description: [
          "Sur un pied, puis sur l’autre",
          "En équilibre sur un coussin",
          "Deux positions sur un coussin",
        ][index],
      };
    case "rope":
      return {
        caption: ["20 sauts de suite", "60 tours en 1 min", "5 min sans pause"][
          index
        ],
        description: [
          "Garder le rythme sans s’arrêter",
          "Enchaîner un tour par seconde",
          "Changer de saut chaque minute",
        ][index],
      };
    case "throw":
      return {
        caption: index === 2 ? "3 façons · 5 lancers" : "5 lancers par main",
        description: [
          "Par-dessus la tête à 7 m",
          "Main forte à 15 m, autre main à 10 m",
          "Varier les lancers avec un ballon multisport",
        ][index],
      };
    case "core":
      return {
        caption: ["5 fois de chaque côté", "2 × 30 s", "3 × 20 répétitions"][
          index
        ],
        description: [
          "Rouler sans poser les bras ni les jambes",
          "Enchaîner sur le dos puis sur le ventre",
          "Renforcer le dos, le ventre et les côtés",
        ][index],
      };
  }
}

/** Show one upcoming exercise from each family before filling the remaining slots. */
export function passportHighlights(p: Passport) {
  if (p.status === "ap" || earned(p.marks, "Or", p.medal)) return null;
  const level = activeLevel(p.marks, p.medal);
  const pending = skills.filter(([id]) =>
    !p.marks.some(mark => mark.level === level && mark.skill === id && mark.passed)
  );
  const first = pending.filter(([, , group], index) =>
    pending.findIndex(item => item[2] === group) === index
  );
  const next = [...first, ...pending.filter(skill => !first.includes(skill))].slice(0, 4);
  return { level, count: skills.length - pending.length, next };
}
