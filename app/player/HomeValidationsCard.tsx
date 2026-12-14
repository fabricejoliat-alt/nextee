import Medal from "@/components/passport/Medal";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { pickLocaleText } from "@/lib/i18n/pickLocaleText";
import { stageLabel } from "@/lib/golfStage";
import {
  exerciseCard,
  passportHighlights,
  photo,
  skills,
} from "@/lib/juniorPassport";
import type { ValidationDashboardPayload } from "@/lib/validations";
import ui from "@/components/player/PlayerUI.module.css";
import styles from "./PlayerDashboard.module.css";

const path = "/player/validations";

export default function HomeValidationsCard({
  dashboard,
  locale,
  loading,
}: {
  dashboard: ValidationDashboardPayload | null;
  locale: string;
  loading: boolean;
}) {
  const tr = (fr: string, en: string, de?: string, it?: string) =>
    pickLocaleText(locale, fr, en, de, it);
  const schoolTitle = tr("École de golf", "Golf school", "Golfschule", "Scuola di golf");
  const passports = dashboard?.classic
    ? []
    : (dashboard?.passports?.filter((p) => p.status !== "ap") ?? []);
  const journeys = passports.map((p) => ({
    p,
    progress: passportHighlights(p),
  }));
  const progress = journeys.length === 1 ? journeys[0].progress : null;
  const complete =
    journeys.length > 0 && journeys.every((journey) => !journey.progress);
  const subtitle = complete
    ? tr(
        "Médaille Or obtenue",
        "Gold medal earned",
        "Goldmedaille erreicht",
        "Medaglia d’oro ottenuta",
      )
    : progress
      ? [
          tr("Objectif", "Goal", "Ziel", "Obiettivo") +
            " " +
            stageLabel(progress.level, locale),
          progress.count +
            "/" +
            skills.length +
            " " +
            tr(
              "ateliers validés",
              "exercises passed",
              "Übungen bestanden",
              "esercizi superati",
            ),
        ].join(" · ")
      : tr(
          "Les prochains objectifs de chaque section.",
          "The next goal in each section.",
        );
  const rows = journeys.length
    ? journeys
        .flatMap(({ p, progress }) => {
          if (!progress) return [];
          const { level, next } = progress;
          return next.map(([id, name, group], index) => ({
            index,
            href:
              path + "?" + new URLSearchParams({ passport: p.org, skill: id }),
            image: photo(level, id),
            category:
              journeys.length > 1
                ? p.club + " · " + stageLabel(level, locale)
                : group,
            title: name,
            description: exerciseCard(level, id).caption,
          }));
        })
        .sort((a, b) => a.index - b.index)
        .slice(0, 4)
    : (dashboard?.sections ?? [])
        .filter((section) => section.is_active && section.exercises.length > 0)
        .sort((a, b) => a.sort_order - b.sort_order)
        .slice(0, 4)
        .map((section) => {
          const next =
            section.exercises.find(
              (exercise) => exercise.is_unlocked && !exercise.is_validated,
            ) ??
            section.exercises.find((exercise) => !exercise.is_validated) ??
            section.exercises.at(-1);
          const attempts = next?.attempts.length ?? 0;
          return {
            href:
              path +
              "?section_id=" +
              encodeURIComponent(section.id) +
              (next ? "&exercise_id=" + encodeURIComponent(next.id) : ""),
            image: next?.illustration_url,
            category: section.name,
            title: next?.name ?? tr("Parcours terminé", "Journey completed"),
            description:
              attempts +
              " " +
              tr(
                attempts > 1 ? "tentatives" : "tentative",
                attempts > 1 ? "attempts" : "attempt",
              ),
          };
        });

  return (
    <section className={ui.panel + " " + styles.homeValidationCard}>
      <div className={ui.panelHeader + " " + styles.learningCardHeader}>
        <div>
          <h2>{dashboard?.golfSchool ? schoolTitle : tr("Mes prochaines validations", "My next validations")}</h2>
          <p>{subtitle}</p>
        </div>
        <Link
          className={ui.textLink}
          href={path}
          aria-label={dashboard?.golfSchool
            ? schoolTitle
            : tr("Toutes mes validations", "All my validations")}
        >
          <ArrowRight size={16} />
        </Link>
      </div>
      {loading ? (
        <div className={ui.skeleton + " " + styles.homeValidationLoading}>
          <span />
          <span />
          <span />
          <span />
        </div>
      ) : rows.length ? (
        <div className={ui.eventList + " " + styles.alignedCardContent}>
          {rows.map((row) => (
            <Link
              key={row.href}
              href={row.href}
              className={styles.validationHomeItem}
            >
              <span className={styles.validationThumbnail}>
                {row.image ? (
                  <Image src={row.image} alt="" fill sizes="92px" />
                ) : (
                  <ShieldCheck size={22} aria-hidden="true" />
                )}
              </span>
              <span className={styles.validationHomeContent}>
                <small>{row.category}</small>
                <b>{row.title}</b>
                <span>{row.description}</span>
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          ))}
        </div>
      ) : (
        <Link className={styles.homeValidationEmpty} href={path}>
          {complete ? <Medal level="Or" /> : <ShieldCheck size={22} />}
          <span>
            {complete
              ? tr(
                  "Revoir mon passeport",
                  "Review my passport",
                  "Meinen Pass ansehen",
                  "Rivedi il mio passaporto",
                )
              : tr(
                  "Découvrir mon parcours de validations",
                  "Discover my validation journey",
                )}
          </span>
          <ArrowRight size={16} />
        </Link>
      )}
    </section>
  );
}
