"use client";
import buttons from "@/components/admin/organizations/OrganizationSettingsAdmin.module.css";
import { useState } from "react";
import { passportPost } from "@/components/passport/PlayerPassport";
import styles from "@/components/passport/Passport.module.css";
type Entry = {
  id: string;
  effective_date: string;
  value: number;
  note: string | null;
};
export default function HandicapEditor({
  club,
  player,
  entries,
  reload,
  training,
}: {
  club: string;
  player: string;
  entries: Entry[];
  reload: () => void;
  training: boolean;
}) {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Zurich",
  });
  const [id, setId] = useState("");
  const [date, setDate] = useState(today);
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function select(id: string) {
    const entry = entries.find((e) => e.id === id);
    setId(id);
    setDate(entry?.effective_date ?? today);
    setValue(entry ? String(entry.value) : "");
    setNote(entry?.note ?? "");
    setError("");
  }
  async function save(action: string) {
    if (
      action === "delete" &&
      !window.confirm("Supprimer cette entrée de handicap ?")
    )
      return;
    setBusy(true);
    setError("");
    try {
      await passportPost(
        `/api/manager/clubs/${club}/players/${player}/handicap-history`,
        { action, entry: id || null, effective_date: date, value, note },
      );
      select("");
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className={styles.panel}
      onSubmit={(e) => {
        e.preventDefault();
        void save(id ? "edit" : "create");
      }}
    >
      <h2>Gérer le handicap</h2>
      {training && (
        <p>
          Le handicap reste vide jusqu’à l’AP. Tu peux corriger les entrées
          précédentes.
        </p>
      )}
      <div className={styles.fields}>
        {!!entries.length && (
          <label>
            Entrée
            <select
              disabled={busy}
              value={id}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">
                {training ? "Choisir une date" : "Nouvelle entrée"}
              </option>
              {entries.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.effective_date} · {e.value.toFixed(1).replace(".", ",")}
                </option>
              ))}
            </select>
          </label>
        )}
        {(!training || id) && (
          <>
            <label>
              Date d’effet
              <input
                type="date"
                required
                max={today}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label>
              Handicap
              <input
                required
                inputMode="decimal"
                placeholder="Ex. 43,4"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </label>
            <label>
              Note facultative
              <input
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </>
        )}
      </div>
      {(!training || id) && (
        <div className={styles.actions}>
          <button disabled={busy} className={buttons.primaryButton}>
            {id ? "Enregistrer la modification" : "Ajouter une entrée"}
          </button>
          {id && (
            <button
              type="button"
              disabled={busy}
              className={buttons.dangerButton}
              onClick={() => save("delete")}
            >
              Supprimer
            </button>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
