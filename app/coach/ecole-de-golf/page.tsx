"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "@/components/i18n/AppI18nProvider";
import type { Passport } from "@/lib/juniorPassport";
import { organizationFetch } from "@/lib/organizationFetch";
import { supabase } from "@/lib/supabaseClient";
import CoachPassport from "@/components/passport/CoachPassport";
import styles from "@/app/coach/validations/CoachValidations.module.css";

export default function GolfSchoolPage() {
  const { t } = useI18n();
  const title = t("coach.nav.golfSchool");
  const [items, setItems] = useState<Passport[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const reload = () => setRevision(value => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!data.session) throw new Error("Missing session");
        const params = new URLSearchParams();
        const eventId = new URLSearchParams(window.location.search).get("event_id");
        if (eventId) params.set("event_id", eventId);
        const response = await organizationFetch(`/api/coach/validations?${params}`, {
          headers: { Authorization: `Bearer ${data.session.access_token}` },
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) throw new Error("Load failed");
        const dashboard = await response.json();
        if (!controller.signal.aborted) {
          setItems(dashboard.passports.filter((p: Passport) => p.status !== "ap"));
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [revision]);

  return <div className={styles.page}>
    <nav data-ui="breadcrumb" className={styles.breadcrumb} aria-label={t("common.breadcrumb")}><Link href="/coach">{t("common.coach")}</Link> / {title}</nav>
    <header className={styles.topline}><h1>{title}</h1></header>
    {failed ? <div role="alert">{t("coach.error.load")} <button type="button" onClick={reload}>{t("coach.retry")}</button></div>
      : items.length ? <CoachPassport items={items} reload={reload} />
      : <p role="status">{loading ? t("common.loading") : t("coach.golfSchool.empty")}</p>}
  </div>;
}
