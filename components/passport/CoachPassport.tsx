"use client";
import GolfStage from "./GolfStage";
import buttons from "@/components/admin/organizations/OrganizationSettingsAdmin.module.css";
import { useState } from "react";
import {
  levels,
  skills,
  instruction,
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
    <section className={styles.panel}>
      <h2>{managerView ? "Suivi des ateliers" : "Passeports juniors"}</h2>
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
      </div>
      {person && !managerView && (
        <div className={styles.context}>
          <strong>
            {status === "ap"
              ? "AP confirmée"
              : status === "learning"
                ? "En formation"
                : "Médaille " + status + " obtenue"}
          </strong>
          {level && (
            <span>
              Objectif {level} ·{" "}
              {person.marks.filter((m) => m.level === level && m.passed).length}{" "}
              / {skills.length} ateliers validés
            </span>
          )}
          {person.status === "unknown" && (
            <span>
              Le manager doit ouvrir le passeport pour démarrer les ateliers.
            </span>
          )}
          {person.status === "learning" && !level && (
            <span>
              Les trois médailles sont acquises. Le manager peut confirmer l’AP.
            </span>
          )}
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
          {learners.map(({ p, level: l }) => {
            const range = scoreRange(l, skill),
              mark = p.marks.find((m) => m.level === l && m.skill === skill);
            const holes =
              cards[p.player] ??
              mark?.holes ??
              Array.from({ length: 3 * (levels.indexOf(l) + 1) }, (_, i) => ({
                par: 3 + (i % 3),
                strokes: 0,
              }));
            return (
              <div key={p.player} className={styles.learner}>
                <label className={styles.row}>
                  <span>
                    {p.name} · {l}
                    {mark?.passed ? " ✓" : ""}
                  </span>
                  {skill === "course" ? (
                    <span>{mark?.score ? mark.score + " coups" : ""}</span>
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
                                    ? { ...x, [key]: Number(e.target.value) }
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
                <small>{instruction(l, skill)}</small>
              </div>
            );
          })}
          <button
            className={buttons.primaryButton}
            disabled={busy || !Object.values(draft).some(Boolean)}
            onClick={() => save("mark")}
          >
            Enregistrer les résultats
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
          {person && (
            <details>
              <summary>Valider un atelier du carnet papier</summary>
              <button
                className={buttons.secondaryButton}
                disabled={busy}
                onClick={() => save("credit")}
              >
                Valider · {skills.find(([id]) => id === skill)?.[1]} {level}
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
        <PlayerPassport
          key={person.player + person.status + level}
          p={person}
          canPractice={false}
        />
      )}
    </section>
  );
}
