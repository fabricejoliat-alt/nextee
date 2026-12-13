"use client";
import styles from "@/components/admin/AdminHomeStats.module.css";
import Link from "next/link";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabaseClient";
import CoachPassport from "@/components/passport/CoachPassport";
import type { Passport } from "@/lib/juniorPassport";
export default function ManagerPassports() {
  const [items, setItems] = useState<Passport[]>([]);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState("Chargement…");
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const response = await fetch("/api/coach/validations", {
          headers: { Authorization: "Bearer " + data.session?.access_token },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Chargement impossible.");
        const json = await response.json();
        if (!controller.signal.aborted) {
          setItems(json.passports.filter((p: Passport) => p.manager));
          setStatus("Aucun passeport à gérer.");
        }
      } catch (e) {
        if (!controller.signal.aborted)
          setStatus(e instanceof Error ? e.message : "Chargement impossible.");
      }
    })();
    return () => controller.abort();
  }, [revision]);
  return (
    <main className={styles.page}>
      <nav data-ui="breadcrumb" aria-label="Fil d’Ariane">
        <Link href="/manager/players">Juniors</Link> / Passeports juniors
      </nav>
      <header className={styles.topline}>
        <h1>Passeports juniors</h1>
      </header>
      {items.length ? (
        <CoachPassport
          managerView
          items={items}
          reload={() => setRevision((v) => v + 1)}
        />
      ) : (
        <p className={styles.lead} role="status">
          {status}
        </p>
      )}
    </main>
  );
}
