"use client";
import { useState } from "react";
import { golfStage, levels, type Passport } from "@/lib/juniorPassport";
import { passportPost } from "./PlayerPassport";
import styles from "./Passport.module.css";

export default function GolfStage({
  p,
  manager,
  reload,
}: {
  p: Passport;
  manager: boolean;
  reload: () => void;
}) {
  const current = golfStage(p);
  const [stage, setStage] = useState<string>(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    if (
      current === "ap" &&
      stage !== "ap" &&
      !window.confirm(
        "Repasser en formation suspend le handicap actuel et les validations AP. L’historique est conservé. Continuer ?",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await passportPost(
        manager
          ? `/api/manager/clubs/${p.org}/players/${p.player}/handicap-history`
          : "/api/coach/passport",
        { action: "stage", org: p.org, stage, rows: [{ player: p.player }] },
      );
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.panel}>
      <label>
        Statut golf
        <select
          value={stage}
          disabled={busy || (!manager && current === "ap")}
          onChange={(e) => setStage(e.target.value)}
        >
          <option value="learning">En formation</option>
          {levels.map((l) => (
            <option key={l}>{l}</option>
          ))}
          {(manager || current === "ap") && <option value="ap">AP</option>}
        </select>
      </label>
      {current !== "ap" && (
        <small>
          Choisis la dernière médaille obtenue. Les exercices validés sont
          conservés.
        </small>
      )}
      {(current !== stage || p.status === "unknown") && (
        <button
          className="btn btn-primary"
          type="button"
          disabled={busy}
          onClick={submit}
        >
          Enregistrer le statut
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
