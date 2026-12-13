"use client";
import {
  BookOpenCheck,
  ChevronDown,
  CircleCheck,
  ClipboardCheck,
  Save,
  Users,
} from "lucide-react";
import ui from "@/app/coach/validations/CoachValidations.module.css";
import Image from "next/image";
import GolfStage from "./GolfStage";
import buttons from "@/components/admin/organizations/OrganizationSettingsAdmin.module.css";
import { useState } from "react";
import {
  levels,
  skills,
  instruction,
  exerciseCard,
  photo,
  playingTest,
  type Hole,
  scoreRange,
  workshopLevel,
  golfStage,
  type Passport,
  type Skill,
} from "@/lib/juniorPassport";
import PlayerPassport, { passportPost } from "./PlayerPassport";
import styles from "./Passport.module.css";

export default function CoachPassport({
  items,
  managerView = false,
  reload,
}: {
  items: Passport[];
  managerView?: boolean;
  reload: () => void;
}) {
  const [club, setClub] = useState(items[0]?.org ?? "");
  const [player, setPlayer] = useState(() =>
    typeof window === "undefined"
      ? ""
      : (new URLSearchParams(window.location.search).get("player_id") ?? ""),
  );
  const [skill, setSkill] = useState<Skill>("putting");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [cards, setCards] = useState<Record<string, Hole[]>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const clubs = Array.from(new Map(items.map((p) => [p.org, p.club])));
  const group = items.filter((p) => p.org === club);
  const person = group.find((p) => p.player === player);
  const learners = (person ? [person] : group).flatMap((p) => {
    const level = workshopLevel(p);
    return level ? [{ p, level }] : [];
  });
  const level = person ? workshopLevel(person) : null;
  const status = person && golfStage(person);
  const title = skills.find(([id]) => id === skill)?.[1];
  const workshopGroups = levels
    .map((l) => ({
      level: l,
      juniors: learners.filter((item) => item.level === l),
    }))
    .filter((group) => group.juniors.length);
  const badge = {
    Bronze: ui.badgeBronze,
    Argent: ui.badgeSilver,
    Or: ui.badgeGold,
  };
  const actionClass = managerView
    ? buttons.secondaryButton
    : ui.challengerButton;
  function clearDraft() {
    setCards({});
    setDraft({});
    setMessage("");
  }
  async function save(action: "mark" | "credit", confirmAP = false) {
    setBusy(true);
    setMessage("");
    try {
      const rows =
        action === "mark"
          ? learners
              .filter(({ p }) => draft[p.player])
              .map(({ p, level }) => ({
                player: p.player,
                level,
                score: Number(draft[p.player]),
                passed: draft[p.player] === "yes",
                holes: cards[p.player],
              }))
          : [{ player }];
      await passportPost("/api/coach/passport", {
        action,
        confirmAP,
        org: club,
        skill,
        level,
        rows,
      });
      setDraft({});
      setCards({});
      setMessage("Enregistré.");
      reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={`${ui.catalogPanel} ${styles.panel}`}>
      <header className={`${ui.panelHeader} ${styles.header}`}>
        <div>
          <h2>{managerView ? "Suivi des ateliers" : "Passeports juniors"}</h2>
          <p>
            Valide les ateliers du niveau en cours, en groupe ou pour un seul
            junior.
          </p>
        </div>
        {!person && (
          <span className={ui.summary}>
            <Users size={16} aria-hidden="true" />
            {learners.length} {learners.length === 1 ? "junior" : "juniors"} en
            formation
          </span>
        )}
      </header>
      <div className={styles.fields}>
        <label>
          Club
          <select
            value={club}
            onChange={(e) => {
              setClub(e.target.value);
              setPlayer("");
              clearDraft();
            }}
          >
            {clubs.map(([id, name]) => (
              <option value={id} key={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Junior
          <select
            value={player}
            onChange={(e) => {
              setPlayer(e.target.value);
              clearDraft();
            }}
          >
            <option value="">Atelier collectif</option>
            {group.map((p) => (
              <option value={p.player} key={p.player}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {learners.length > 0 && (
          <label>
            Atelier
            <select
              aria-label="Atelier"
              value={skill}
              onChange={(e) => {
                setSkill(e.target.value as Skill);
                clearDraft();
              }}
            >
              {skills.map(([id, name]) => (
                <option value={id} key={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {person && !managerView && (
        <div className={ui.detail}>
          <span aria-hidden="true">
            <CircleCheck size={14} />
          </span>
          <div>
            <b>
              {status === "ap"
                ? "AP confirmée"
                : status === "learning"
                  ? "En formation"
                  : "Médaille " + status + " obtenue"}
            </b>
            {level && (
              <p>
                Objectif {level} ·{" "}
                {
                  person.marks.filter((m) => m.level === level && m.passed)
                    .length
                }{" "}
                / {skills.length} ateliers validés
              </p>
            )}
            {person.status === "unknown" && (
              <p>
                Le manager doit ouvrir le passeport pour démarrer les ateliers.
              </p>
            )}
            {person.status === "learning" && !level && (
              <p>
                Les trois médailles sont acquises. Le manager peut confirmer
                l’AP.
              </p>
            )}
          </div>
        </div>
      )}
      {person && managerView && person.manager && (
        <GolfStage
          key={
            person.player +
            person.status +
            person.medal +
            person.marks.filter((m) => m.passed).length
          }
          p={person}
          reload={reload}
        />
      )}
      {learners.length > 0 && (
        <>
          {workshopGroups.map(({ level: l, juniors }) => (
            <section className={ui.sectionPanel} key={l}>
              <header className={ui.sectionHeader}>
                <div className={ui.sectionTitleRow}>
                  <h2>{title}</h2>
                  <span className={`${ui.badge} ${badge[l]}`}>{l}</span>
                </div>
                <span className={`${ui.resultCount} ${styles.count}`}>
                  {
                    juniors.filter(({ p }) =>
                      p.marks.some(
                        (m) => m.level === l && m.skill === skill && m.passed,
                      ),
                    ).length
                  }{" "}
                  / {juniors.length} validé{juniors.length > 1 ? "s" : ""}
                </span>
              </header>
              <div className={ui.exerciseRow}>
                <div className={ui.exerciseContent}>
                  <div className={styles.artwork}>
                    <Image
                      width={336}
                      height={189}
                      unoptimized
                      className={`${ui.exerciseIllustration} ${styles.illustration}`}
                      src={photo(l, skill)}
                      alt={title + " · " + l}
                    />
                    <span>{exerciseCard(l, skill).caption}</span>
                  </div>
                  <div className={ui.detail}>
                    <span aria-hidden="true">
                      <ClipboardCheck size={14} />
                    </span>
                    <div>
                      <b>Consigne</b>
                      <p>{instruction(l, skill)}</p>
                    </div>
                  </div>
                </div>
                {juniors.map(({ p }) => {
                  const range = scoreRange(l, skill),
                    mark = p.marks.find(
                      (m) => m.level === l && m.skill === skill,
                    );
                  const holes =
                    cards[p.player] ??
                    mark?.holes ??
                    Array.from(
                      { length: 3 * (levels.indexOf(l) + 1) },
                      (_, i) => ({
                        par: 3 + (i % 3),
                        strokes: 0,
                      }),
                    );
                  return (
                    <div key={p.player} className={styles.learner}>
                      <label className={styles.row}>
                        <span className={styles.name}>
                          {p.name}
                          {mark?.passed && (
                            <span className={`${ui.badge} ${ui.badgeElite}`}>
                              <CircleCheck size={12} aria-hidden="true" />
                              Validé
                            </span>
                          )}
                        </span>
                        {skill === "course" ? (
                          <span>
                            {mark?.score ? mark.score + " coups" : ""}
                          </span>
                        ) : range ? (
                          <input
                            type="number"
                            min={range.min}
                            max={range.max}
                            placeholder={
                              mark?.score?.toString() ??
                              (skill === "putting" ? "Coups" : "Sur 6")
                            }
                            value={draft[p.player] ?? ""}
                            onChange={(e) =>
                              setDraft({ ...draft, [p.player]: e.target.value })
                            }
                          />
                        ) : (
                          <select
                            value={draft[p.player] ?? ""}
                            onChange={(e) =>
                              setDraft({ ...draft, [p.player]: e.target.value })
                            }
                          >
                            <option value="">Résultat</option>
                            <option value="yes">Acquis</option>
                            <option value="no">À retravailler</option>
                          </select>
                        )}
                      </label>
                      {skill === "course" && (
                        <details>
                          <summary>Carte de score</summary>
                          {holes.map((h, i) => (
                            <div className={styles.row} key={i}>
                              <span>Trou {i + 1}</span>
                              {(["par", "strokes"] as const).map((key) => (
                                <label key={key}>
                                  {key === "par" ? "Par" : "Coups"}
                                  <input
                                    type="number"
                                    min={key === "par" ? 3 : 1}
                                    max={key === "par" ? 5 : 99}
                                    value={h[key] || ""}
                                    onChange={(e) => {
                                      const next = holes.map((x, j) =>
                                        j === i
                                          ? {
                                              ...x,
                                              [key]: Number(e.target.value),
                                            }
                                          : x,
                                      );
                                      setCards({ ...cards, [p.player]: next });
                                      setDraft({
                                        ...draft,
                                        [p.player]: playingTest(l, next)
                                          ? "card"
                                          : "",
                                      });
                                    }}
                                  />
                                </label>
                              ))}
                            </div>
                          ))}
                        </details>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          <div className={styles.actions}>
            <button
              className={
                managerView
                  ? buttons.primaryButton
                  : `${ui.challengerButton} ${styles.save}`
              }
              disabled={busy || !Object.values(draft).some(Boolean)}
              onClick={() => save("mark")}
            >
              <Save size={15} aria-hidden="true" /> Enregistrer les résultats
            </button>
            {managerView &&
              person?.manager &&
              level === "Or" &&
              person.marks.filter(
                (m) => m.passed && !(m.level === "Or" && m.skill === skill),
              ).length ===
                levels.length * skills.length - 1 && (
                <button
                  disabled={busy || !draft[player]}
                  className={buttons.secondaryButton}
                  onClick={() => save("mark", true)}
                >
                  Valider le dernier défi et confirmer l’AP
                </button>
              )}
          </div>
          {person &&
            !person.marks.some(
              (mark) =>
                mark.level === level && mark.skill === skill && mark.passed,
            ) && (
              <details
                className={styles.disclosure}
                key={person.player + level + skill}
              >
                <summary className={actionClass}>
                  <BookOpenCheck size={15} aria-hidden="true" />
                  Valider un atelier du carnet papier
                  <ChevronDown size={14} aria-hidden="true" />
                </summary>
                <button
                  className={actionClass}
                  disabled={busy}
                  onClick={() => save("credit")}
                >
                  Valider · {title} {level}
                </button>
              </details>
            )}
        </>
      )}
      {!person && !learners.length && (
        <p>
          Aucun atelier en attente. Sélectionne un junior pour consulter son
          passeport.
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {person && (
        <details className={styles.disclosure} key={person.player}>
          <summary className={actionClass}>
            <ClipboardCheck size={15} aria-hidden="true" />
            Consulter le passeport de {person.name}
            <ChevronDown size={14} aria-hidden="true" />
          </summary>
          <PlayerPassport
            key={person.player + person.status + level}
            p={person}
            canPractice={false}
          />
        </details>
      )}
    </section>
  );
}
