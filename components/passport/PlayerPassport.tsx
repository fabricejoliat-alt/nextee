"use client";
import { useEffect, useId, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  ClipboardList,
  Lock,
  Target,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import {
  levels,
  skills,
  photo,
  instruction,
  ruleSituations,
  earned,
  activeLevel,
  exerciseCard,
  golfStage,
  type Passport,
  type Skill,
} from "@/lib/juniorPassport";
import styles from "./PlayerPassport.module.css";
import ui from "@/app/player/validations/PlayerValidations.module.css";
import Medal from "./Medal";
import Image from "next/image";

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
  const uid = useId();
  const [requested] = useState(() => {
    if (typeof window === "undefined") return;
    const query = new URLSearchParams(window.location.search);
    if (query.get("passport") !== p.org) return;
    return skills.find(([id]) => id === query.get("skill"))?.[0];
  });
  const [open, setOpen] = useState<Skill[]>(requested ? [requested] : []);
  useEffect(() => {
    if (!requested) return;
    const frame = requestAnimationFrame(() =>
      document.getElementById(uid + "-" + requested)?.closest("article")?.scrollIntoView({ block: "center" })
    );
    return () => cancelAnimationFrame(frame);
  }, [requested, uid]);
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
  const done = earned(p.marks, level, p.medal);
  const stage = golfStage(p);
  const future =
    levels.indexOf(level) > levels.indexOf(activeLevel(p.marks, p.medal));
  return (
    <section
      className={`${styles.passport} ${ui.content}`}
      aria-label={"Passeport · " + p.club}
    >
      <header className={ui.summary}>
        <div className={ui.summaryTop}>
          <div>
            <span className={ui.eyebrow}>{p.club}</span>
            <h2>Mon chemin vers l’AP</h2>
          </div>
          <span className={ui.summaryCaption}>
            {stage === "ap"
              ? "AP confirmée" +
                (p.apDate
                  ? " le " + new Date(p.apDate).toLocaleDateString("fr-CH")
                  : "")
              : stage === "learning"
                ? "En formation"
                : "Médaille " + stage + " obtenue"}
          </span>
        </div>
        {p.status === "unknown" && (
          <p>
            Découvre les défis. Ton club peut ouvrir ton passeport ou confirmer
            ton AP.
          </p>
        )}
        <div
          className={styles.levels}
          role="group"
          aria-label="Consulter les défis par médaille"
        >
          {levels.map((l) => {
            const obtained = earned(p.marks, l, p.medal);
            return (
              <button
                type="button"
                key={l}
                aria-pressed={level === l}
                onClick={() => {
                  if (level === l) return;
                  setLevel(l);
                  setOpen([]);
                  setAnswer(null);
                  setError("");
                }}
              >
                <Medal level={l} />
                <span>
                  {l}
                  {obtained && (
                    <CheckCircle2 size={15} aria-label="Médaille obtenue" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
        <div className={styles.progressLabel} aria-live="polite">
          {done
            ? "Médaille " + level + " obtenue !"
            : level + " · " + count + " / " + skills.length + " défis validés"}
          {future && (
            <span>
              <Lock size={12} aria-hidden="true" />
              Validation après la médaille {levels[levels.indexOf(level) - 1]}
            </span>
          )}
        </div>
        <div
          className={ui.progress}
          role="progressbar"
          aria-label={"Progression " + level}
          aria-valuemin={0}
          aria-valuemax={skills.length}
          aria-valuenow={done ? skills.length : count}
        >
          <span
            style={{
              width: (done ? 100 : (count / skills.length) * 100) + "%",
            }}
          />
        </div>
      </header>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={ui.exerciseGrid}>
        {skills.map(([id, name, group]) => {
          const mark = p.marks.find((m) => m.level === level && m.skill === id);
          const trained = practiced.includes(level + "/" + id);
          const expanded = open.includes(id);
          const detailId = uid + "-" + id;
          const { caption, description } = exerciseCard(level, id);
          const StatusIcon =
            mark?.passed || done
              ? CheckCircle2
              : mark || trained
                ? Clock3
                : future
                  ? Lock
                  : Target;
          const status = mark?.passed
            ? "Validé"
            : done
              ? "Médaille acquise"
              : mark
                ? "À retravailler"
                : trained
                  ? "Entraîné"
                  : future
                    ? "À découvrir"
                    : "À faire";
          const tone =
            mark?.passed || done
              ? ui.statusDone
              : mark || trained
                ? ui.statusProgress
                : future
                  ? ui.statusLocked
                  : ui.statusTodo;
          return (
            <article key={level + id} className={ui.exerciseCard}>
              <div className={ui.imageFrame}>
                <Image
                  src={photo(level, id)}
                  alt={name + " · " + level}
                  width={1120}
                  height={630}
                  unoptimized
                />
                <span className={styles.caption}>{caption}</span>
              </div>
              <div className={ui.cardBody}>
                <div className={ui.cardMeta}>
                  <span className={`${ui.status} ${tone}`}>
                    <StatusIcon size={14} aria-hidden="true" />
                    {status}
                  </span>
                  <span className={ui.sequence}>{group}</span>
                </div>
                <h3>{name}</h3>
                <p className={ui.cardDescription}>{description}</p>
                <button
                  type="button"
                  className={`btn ${mark?.passed || done || future ? "" : "btn-primary"} ${ui.cardAction}`}
                  onClick={() =>
                    setOpen((prev) =>
                      prev.includes(id)
                        ? prev.filter((s) => s !== id)
                        : [...prev, id],
                    )
                  }
                  aria-expanded={expanded}
                  aria-controls={detailId}
                >
                  {expanded
                    ? "Fermer"
                    : mark?.passed
                      ? "Voir la validation"
                      : !canPractice ||
                          done ||
                          future ||
                          p.status !== "learning"
                        ? "Voir le défi"
                        : trained || mark
                          ? "Continuer"
                          : "Commencer"}
                  {expanded ? (
                    <ChevronUp size={15} aria-hidden="true" />
                  ) : (
                    <ChevronDown size={15} aria-hidden="true" />
                  )}
                </button>
              </div>
              {expanded && (
                <div className={ui.detail} id={detailId}>
                  <div className={ui.detailFact}>
                    <div>
                      <ClipboardList size={15} aria-hidden="true" />
                      <strong>Consigne</strong>
                    </div>
                    <p>{instruction(level, id)}</p>
                  </div>
                  {id === "rules" && (
                    <fieldset>
                      <legend>{ruleSituations[level].question}</legend>
                      <div className={styles.actions}>
                        {ruleSituations[level].choices.map((c, i) => (
                          <button
                            key={c}
                            className={answer === i ? "btn btn-primary" : "btn"}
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
                      {mark.passed ? "Validé" : "À retravailler"} ·{" "}
                      {mark.credited_by} ·{" "}
                      {new Date(mark.updated_at).toLocaleDateString("fr-CH")}
                      {mark.score != null
                        ? " · " +
                          mark.score +
                          (id === "putting" || id === "course"
                            ? " coups"
                            : " / 6")
                        : ""}
                    </p>
                  )}
                  {canPractice &&
                    p.status === "learning" &&
                    !done &&
                    !trained &&
                    !mark?.passed && (
                      <button
                        className="btn btn-primary"
                        disabled={busy}
                        onClick={() => practice(id)}
                      >
                        Je me suis entraîné
                      </button>
                    )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
