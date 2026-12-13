"use client";
import { useState } from "react";
import { Award, CheckCircle2 } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import {
  levels,
  skills,
  photo,
  instruction,
  ruleSituations,
  earned,
  activeLevel,
  type Passport,
  type Skill,
} from "@/lib/juniorPassport";
import styles from "./Passport.module.css";

export async function passportPost(path: string, body: unknown) {
  const { data } = await supabase.auth.getSession();
  const result = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (data.session?.access_token ?? ""),
    },
    body: JSON.stringify(body),
  });
  if (!result.ok)
    throw new Error(
      (await result.json()).error ?? "Enregistrement impossible.",
    );
}
export default function PlayerPassport({
  p,
  canPractice,
}: {
  p: Passport;
  canPractice: boolean;
}) {
  const [level, setLevel] = useState(activeLevel(p.marks, p.medal));
  const [practiced, setPracticed] = useState(p.practiced ?? []);
  const [answer, setAnswer] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const count = p.marks.filter((m) => m.level === level && m.passed).length;
  async function practice(skill: Skill) {
    setBusy(true);
    setError("");
    try {
      await passportPost("/api/player/passport", { org: p.org, level, skill });
      setPracticed((prev) => [...prev, level + "/" + skill]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={styles.panel}>
      <header>
        <small>{p.club}</small>
        <h2>Mon chemin vers l’AP</h2>
        {p.status !== "ap" && (
          <small>
            {p.medal ? "Médaille acquise · " + p.medal : "En formation"}
          </small>
        )}
      </header>
      {p.apDate && (
        <p>AP confirmée le {new Date(p.apDate).toLocaleDateString("fr-CH")}</p>
      )}
      {p.status === "unknown" && (
        <p>
          Découvre les défis. Ton club peut ouvrir ton passeport ou confirmer
          ton AP.
        </p>
      )}
      <div className={styles.levels}>
        {levels.map((l) => (
          <button
            key={l}
            data-level={l}
            aria-pressed={level === l}
            onClick={() => {
              setLevel(l);
              setAnswer(null);
            }}
          >
            <Award size={20} />
            {l}
            {earned(p.marks, l, p.medal) && <CheckCircle2 size={16} />}
          </button>
        ))}
      </div>
      <strong>
        {earned(p.marks, level, p.medal)
          ? "Badge " + level + " obtenu !"
          : level + " · " + count + " / " + skills.length + " défis validés"}
      </strong>
      <progress
        value={earned(p.marks, level, p.medal) ? skills.length : count}
        max={skills.length}
        aria-label={"Progression " + level}
      />
      {error && <p role="alert">{error}</p>}
      {skills.map(([id, name, group]) => {
        const mark = p.marks.find((m) => m.level === level && m.skill === id);
        const trained = practiced.includes(level + "/" + id);
        return (
          <details key={level + id}>
            <summary>
              <img
                className={styles.thumbnail}
                src={photo(level, id)}
                alt=""
                loading="lazy"
              />
              <span className={styles.identity}>
                <small>{group}</small>
                {name}
              </span>
              <span>
                {mark?.passed ? "✓ Validé" : trained ? "Entraîné" : "Découvrir"}
              </span>
            </summary>
            <img src={photo(level, id)} alt={name} loading="lazy" />
            <p>{instruction(level, id)}</p>
            {id === "rules" && (
              <fieldset>
                <legend>{ruleSituations[level].question}</legend>
                <div className={styles.actions}>
                  {ruleSituations[level].choices.map((c, i) => (
                    <button
                      key={c}
                      className="btn"
                      aria-pressed={answer === i}
                      onClick={() => setAnswer(i)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                {answer !== null && (
                  <p role="status">
                    {answer === ruleSituations[level].answer
                      ? "Exact ! "
                      : "Essaie encore. "}
                    {ruleSituations[level].tip}
                  </p>
                )}
              </fieldset>
            )}
            {mark && (
              <p>
                {mark.passed ? "Validé" : "À retravailler"} · {mark.credited_by}{" "}
                · {new Date(mark.updated_at).toLocaleDateString("fr-CH")}
                {mark.score != null
                  ? " · " +
                    mark.score +
                    (id === "putting" || id === "course" ? " coups" : " / 6")
                  : ""}
              </p>
            )}
            {canPractice &&
              p.status === "learning" &&
              !trained &&
              !mark?.passed && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => practice(id)}
                >
                  Je me suis entraîné
                </button>
              )}
          </details>
        );
      })}
    </section>
  );
}
