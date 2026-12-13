"use client";
import GolfStage from "./GolfStage";
import { useState } from "react";
import {
  levels,
  skills,
  instruction,
  playingTest,
  type Hole,
  scoreRange,
  activeLevel,
  type Passport,
  type Skill,
  type Level,
} from "@/lib/juniorPassport";
import PlayerPassport, { passportPost } from "./PlayerPassport";
import styles from "./Passport.module.css";

export default function CoachPassport({
  items,
  reload,
}: {
  items: Passport[];
  reload: () => void;
}) {
  const [club, setClub] = useState(items[0]?.org ?? "");
  const [player, setPlayer] = useState(() =>
    typeof window === "undefined"
      ? ""
      : (new URLSearchParams(window.location.search).get("player_id") ?? ""),
  );
  const [skill, setSkill] = useState<Skill>("putting");
  const [level, setLevel] = useState<Level>(
    activeLevel(
      items.find((p) => p.player === player)?.marks ?? [],
      items.find((p) => p.player === player)?.medal,
    ),
  );
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [cards, setCards] = useState<Record<string, Hole[]>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const clubs = Array.from(new Map(items.map((p) => [p.org, p.club])));
  const group = items.filter((p) => p.org === club);
  const person = group.find((p) => p.player === player);
  const learners = (person ? [person] : group).filter(
    (p) => p.status === "learning",
  );
  function stage(p: Passport) {
    return person ? level : activeLevel(p.marks, p.medal);
  }
  async function save(action: string, confirmAP = false) {
    setBusy(true);
    setMessage("");
    try {
      const rows =
        action === "mark"
          ? learners
              .filter((p) => draft[p.player])
              .map((p) => ({
                player: p.player,
                level: stage(p),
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
      <h2>Passeports juniors</h2>
      <label>
        Club
        <select
          value={club}
          onChange={(e) => {
            setClub(e.target.value);
            setPlayer("");
            setDraft({});
            setCards({});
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
            setDraft({});
            setCards({});
            const p = group.find((x) => x.player === e.target.value);
            if (p) setLevel(activeLevel(p.marks, p.medal));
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
      {person && (
        <GolfStage
          key={
            person.player +
            person.status +
            person.medal +
            person.marks.filter((m) => m.passed).length
          }
          p={person}
          manager={false}
          reload={reload}
        />
      )}
      {person?.manager && person.status !== "ap" && (
        <details>
          <summary>Autorisation de parcours</summary>
          <p>Confirme que ce junior a obtenu son AP auprès du club.</p>
          <button className="btn" disabled={busy} onClick={() => save("ap")}>
            Confirmer l’AP acquise
          </button>
        </details>
      )}
      {learners.length > 0 && (
        <>
          {person && (
            <label>
              Niveau
              <select
                value={level}
                onChange={(e) => {
                  setLevel(e.target.value as Level);
                  setDraft({});
                  setCards({});
                }}
              >
                {levels.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Atelier
            <select
              aria-label="Atelier"
              value={skill}
              onChange={(e) => {
                setSkill(e.target.value as Skill);
                setDraft({});
                setCards({});
              }}
            >
              {skills.map(([id, name]) => (
                <option value={id} key={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {learners.map((p) => {
            const l = stage(p),
              range = scoreRange(l, skill),
              mark = p.marks.find((m) => m.level === l && m.skill === skill);
            const holes =
              cards[p.player] ??
              mark?.holes ??
              Array.from({ length: 3 * (levels.indexOf(l) + 1) }, (_, i) => ({
                par: 3 + (i % 3),
                strokes: 0,
              }));
            return (
              <div key={p.player}>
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
            className="btn btn-primary"
            disabled={busy || !Object.values(draft).some(Boolean)}
            onClick={() => save("mark")}
          >
            Enregistrer les résultats
          </button>
          {person?.manager &&
            level === "Or" &&
            person.marks.filter(
              (m) => m.passed && !(m.level === "Or" && m.skill === skill),
            ).length === 32 && (
              <button
                disabled={busy || !draft[player]}
                className="btn"
                onClick={() => save("mark", true)}
              >
                Valider le dernier défi et confirmer l’AP
              </button>
            )}
          {person && (
            <details>
              <summary>Reprendre le carnet papier</summary>
              <button
                className="btn"
                disabled={busy}
                onClick={() => save("credit")}
              >
                Reprendre la signature ·{" "}
                {skills.find(([id]) => id === skill)?.[1]} {level}
              </button>
              <p>
                Reconnaître le badge {level} et les niveaux précédents pour{" "}
                {person.name}.
              </p>
              <button
                className="btn"
                disabled={busy}
                onClick={() => save("import")}
              >
                Enregistrer le badge {level}
              </button>
            </details>
          )}
        </>
      )}
      {!person && !learners.length && (
        <p>Sélectionne un junior pour ouvrir son passeport.</p>
      )}
      {message && <p role="status">{message}</p>}
      {person && (
        <PlayerPassport
          key={person.player + person.status}
          p={person}
          canPractice={false}
        />
      )}
    </section>
  );
}
