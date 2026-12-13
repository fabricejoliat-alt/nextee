"use client";

import { organizationFetch as fetch } from "@/lib/organizationFetch";
import ProfileLegalDocuments from "@/components/legal/ProfileLegalDocuments";

import ProfileCustomFieldControl from "@/components/ProfileCustomFieldControl";

import React, { useEffect, useMemo, useRef, useState } from "react";
import NextImage from "next/image";
import { supabase } from "@/lib/supabaseClient";
import Cropper from "react-easy-crop";
import { useI18n } from "@/components/i18n/AppI18nProvider";
import type { AppLocale } from "@/lib/i18n/messages";
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Camera,
  ContactRound,
  Gauge,
  History,
  Settings,
  KeyRound,
  Pencil,
  Save,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import PlayerBreadcrumb from "@/components/player/PlayerBreadcrumb";
import styles from "./PlayerProfile.module.css";
import { isValidPassword } from "@/lib/passwordPolicy";
import TrainingDurationSettings from "@/components/golf/TrainingDurationSettings";
import BiometricLockSettings from "@/components/auth/BiometricLockSettings";
import AccessibleDialog from "@/components/ui/AccessibleDialog";
import { nationalityOptions, normalizeNationality } from "@/lib/nationalities";

type ProfileRow = {
  id: string;

  first_name: string | null;
  last_name: string | null;
  nationality: string | null;
  username: string | null;
  phone: string | null;

  birth_date: string | null; // ISO YYYY-MM-DD
  sex: string | null;

  // ✅ NEW
  handedness: "right" | "left" | "" | null;

  // ✅ Handicap
  handicap: number | null;

  address: string | null;
  postal_code: string | null;
  city: string | null;

  // ✅ NEW — Admin
  avs_no: string | null;

  avatar_url?: string | null; // ✅ NEW
};

type ClubMember = { club_id: string };
type Club = { id: string; name: string | null; org_type: string };
type ProfileCustomField = {
  id: string;
  field_key: string;
  label: string;
  field_type: "text" | "short_text" | "long_text" | "number" | "date" | "boolean" | "select" | "radio" | "checkbox";
  options_json: string[];
  visible_in_profile: boolean;
  editable_in_profile: boolean;
  scope: "permanent" | "season";
  value: string | boolean | string[] | null;
};
type ProfileCustomFieldGroup = {
  member_id: string;
  club_id: string;
  club_name: string;
  season_name: string | null;
  role: "player" | "parent" | "coach" | "manager";
  fields: ProfileCustomField[];
};

type HandicapHistoryEntry = {
  id: string;
  effective_date: string;
  value: number;
  note: string | null;
  created_at: string;
  updated_at: string;
};

type TrainingVolumeTargetRow = {
  id: string;
  ftem_code: string;
  level_label: string;
  handicap_label: string;
  handicap_min: number | null;
  handicap_max: number | null;
  motivation_text: string | null;
  minutes_offseason: number;
  minutes_inseason: number;
  sort_order: number;
};

function getInitials(firstName?: string | null, lastName?: string | null) {
  const f = (firstName ?? "").trim();
  const l = (lastName ?? "").trim();

  const firstInitial = f ? f[0].toUpperCase() : "";
  const lastInitial = l ? l[0].toUpperCase() : "";

  if (!firstInitial && !lastInitial) return "J";
  return `${firstInitial}${lastInitial}`;
}

function isAllowedImage(file: File) {
  const okTypes = ["image/jpeg", "image/png", "image/webp"];
  return okTypes.includes(file.type);
}

function translateAuthMessage(message: string) {
  if (message === "New password should be different from the old password.") {
    return "Le nouveau mot de passe doit être différent de l’ancien.";
  }
  return message;
}

function normalizeDisplayEmail(raw: string | null | undefined) {
  const email = String(raw ?? "").trim().toLowerCase();
  if (!email) return "";
  if (email.endsWith("@noemail.local")) return "";
  return email;
}

function normalizeEmailInput(raw: string | null | undefined) {
  return String(raw ?? "").trim().toLowerCase();
}

function toErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function profileCustomFieldDisplayValue(field: ProfileCustomField, rawValue: string | boolean | string[] | null | undefined) {
  if (rawValue == null || rawValue === "") return "—";
  if (field.field_type === "boolean") return rawValue ? "Oui" : "Non";
  return Array.isArray(rawValue) ? rawValue.join(", ") || "—" : String(rawValue);
}

function staticDisplayValue(rawValue: string | null | undefined) {
  const value = String(rawValue ?? "").trim();
  return value || "—";
}

function formatShortDate(isoDate: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate ?? "").trim());
  if (!match) return isoDate;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

function formatDateRange(fromDate: string, nextMoreRecentDate?: string | null) {
  const fromLabel = formatShortDate(fromDate);
  if (!nextMoreRecentDate) return { fromLabel, toLabel: "aujourd'hui", isOpenEnded: true };
  const nextDate = new Date(`${nextMoreRecentDate}T00:00:00Z`);
  if (Number.isNaN(nextDate.getTime())) return { fromLabel, toLabel: "aujourd'hui", isOpenEnded: true };
  nextDate.setUTCDate(nextDate.getUTCDate() - 1);
  const toLabel = nextDate.toISOString().slice(0, 10);
  return { fromLabel, toLabel: formatShortDate(toLabel), isOpenEnded: false };
}

function parseMonthArray(values: unknown): number[] {
  if (!Array.isArray(values)) return [];
  const uniq = new Set<number>();
  for (const v of values) {
    const n = Number(v);
    if (!Number.isInteger(n)) continue;
    if (n < 1 || n > 12) continue;
    uniq.add(n);
  }
  return Array.from(uniq);
}

function pickTrainingVolumeTarget(
  handicap: number | null | undefined,
  rows: TrainingVolumeTargetRow[]
): TrainingVolumeTargetRow | null {
  if (!rows.length) return null;
  if (typeof handicap !== "number" || !Number.isFinite(handicap)) return rows[0] ?? null;

  const matched = rows.find((row) => {
    if (typeof row.handicap_min !== "number" || typeof row.handicap_max !== "number") return false;
    const lo = Math.min(row.handicap_min, row.handicap_max);
    const hi = Math.max(row.handicap_min, row.handicap_max);
    return handicap >= lo && handicap <= hi;
  });

  return matched ?? rows[0] ?? null;
}

function objectiveForMonth(
  target: TrainingVolumeTargetRow | null,
  seasonMonths: number[],
  offseasonMonths: number[],
  month: number
) {
  if (!target) return 0;
  const inSeason =
    seasonMonths.includes(month) || (!offseasonMonths.includes(month) && seasonMonths.length > 0);
  return inSeason ? target.minutes_inseason : target.minutes_offseason;
}

/** Categorys juniors (SwissGolf-style):
 *  - enfants nés en 2016 et + : U10
 *  - 2014 et + : U12
 *  - 2012 et + : U14
 *  - 2010 et + : U16
 *  - 2008 et + : U18
 *  - plus vieux : Amateur
 */
function getJuniorCategory(birthDateISO: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDateISO.trim());
  if (!m) return "—";
  const year = Number(m[1]);
  if (!Number.isFinite(year)) return "—";

  if (year >= 2016) return "U10";
  if (year >= 2014) return "U12";
  if (year >= 2012) return "U14";
  if (year >= 2010) return "U16";
  if (year >= 2008) return "U18";
  return "Amateur";
}

export default function PlayerProfilePage() {
  const { locale, setLocale, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saveFlash, setSaveFlash] = useState(false);

  // Avatar upload busy is separate so user can still edit fields
  const [avatarBusy, setAvatarBusy] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [viewerRole, setViewerRole] = useState<"player" | "parent">("player");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // clubs (comme page player)
  const [clubs, setClubs] = useState<Club[]>([]);
  const [customFieldGroups, setCustomFieldGroups] = useState<ProfileCustomFieldGroup[]>([]);
  const heroClubLine = useMemo(() => {
    const names = clubs.filter(c=>c.name).map(c=>c.name);
    if (names.length === 0) return "—";
    return names.join(" • ");
  }, [clubs]);

  // form
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [nationality, setNationality] = useState("");
  const countries = useMemo(() => nationalityOptions(locale), [locale]);
  const [phone, setPhone] = useState("");

  const [birthDate, setBirthDate] = useState(""); // YYYY-MM-DD
  const [sex, setSex] = useState(""); // "male" | "female" | "other" | ""

  // ✅ NEW
  const [handedness, setHandedness] = useState<"right" | "left" | "">("");

  // ✅ Handicap
  const [handicap, setHandicap] = useState<string>("");
  const [canEditHandicap,setCanEditHandicap]=useState(false);
  const [handicapHistory, setHandicapHistory] = useState<HandicapHistoryEntry[]>([]);
  const [handicapHistoryLoading, setHandicapHistoryLoading] = useState(false);
  const [handicapHistoryBusy, setHandicapHistoryBusy] = useState(false);
  const [showHandicapHistory, setShowHandicapHistory] = useState(false);
  const [handicapFormMode, setHandicapFormMode] = useState<"create" | "edit">("create");
  const [editingHandicapEntryId, setEditingHandicapEntryId] = useState<string | null>(null);
  const [handicapEffectiveDate, setHandicapEffectiveDate] = useState("");
  const [handicapValueInput, setHandicapValueInput] = useState("");
  const [handicapNote, setHandicapNote] = useState("");
  const [trainingVolumeRows, setTrainingVolumeRows] = useState<TrainingVolumeTargetRow[]>([]);

  const [address, setAddress] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [city, setCity] = useState("");

  // ✅ NEW — Admin
  const [avsNo, setAvsNo] = useState("");

  const canSave = useMemo(() => !busy && !avatarBusy, [busy, avatarBusy]);

  // ✅ Avatar
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveFlashTimeoutRef = useRef<number | null>(null);

  const avatarFallback =
    "https://images.unsplash.com/photo-1535131749006-b7f58c99034b?auto=format&fit=crop&w=240&q=60";

  const [avatarDbUrl, setAvatarDbUrl] = useState<string | null>(null); // stored in profiles.avatar_url

  // ✅ REFRESH: clé dédiée pour forcer le reload de l'image
  const [avatarRefreshKey, setAvatarRefreshKey] = useState<number>(() => Date.now());

  // Crop modal state
  const [photoActionsOpen, setPhotoActionsOpen] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);

  // ✅ REFRESH: utiliser avatarRefreshKey (et pas Date.now()) pour garantir un changement contrôlé
  const avatarUrl = useMemo(() => {
    const base = avatarDbUrl || avatarFallback;
    if (base.startsWith("blob:")) return base;
    return `${base}${base.includes("?") ? "&" : "?"}t=${avatarRefreshKey}`;
  }, [avatarDbUrl, avatarFallback, avatarRefreshKey]);

  function resetHandicapForm() {
    setHandicapFormMode("create");
    setEditingHandicapEntryId(null);
    setHandicapEffectiveDate("");
    setHandicapValueInput("");
    setHandicapNote("");
  }

  function applyHandicapEntries(entries: HandicapHistoryEntry[]) {
    setHandicapHistory(entries);
    const today = new Date().toISOString().slice(0, 10);
    const currentEntry = [...entries]
      .filter((entry) => entry.effective_date <= today)
      .sort((a, b) => b.effective_date.localeCompare(a.effective_date))[0] ?? null;
    setHandicap(currentEntry ? String(currentEntry.value) : "");
  }

  async function loadHandicapHistory(token: string) {
    setHandicapHistoryLoading(true);
    try {
      const res = await fetch("/api/player/handicap-history", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(json?.error ?? "Impossible de charger l'historique du handicap."));
      const entries = Array.isArray(json?.entries) ? (json.entries as HandicapHistoryEntry[]) : [];
      setHandicapHistory(entries);
      setCanEditHandicap(json.can_edit===true);
      setHandicap(json.current_handicap==null?"":String(json.current_handicap));
    } catch (e: unknown) {
      setHandicapHistory([]);
      setInfo(toErrorMessage(e, "Historique du handicap indisponible pour le moment."));
    } finally {
      setHandicapHistoryLoading(false);
    }
  }

  async function loadTrainingVolumeLabels(token: string, clubIds: string[], effectiveUid: string, currentHandicap: number | null) {
    if (clubIds.length === 0) {
      setTrainingVolumeRows([]);
      return;
    }
    try {
      const month = new Date().getMonth() + 1;
      const responses = await Promise.all(
        Array.from(new Set(clubIds)).map(async (clubId) => {
          const res = await fetch(`/api/player/clubs/${clubId}/training-volume?player_id=${encodeURIComponent(effectiveUid)}`, {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) return null;
          const rows = Array.isArray(json?.rows) ? (json.rows as TrainingVolumeTargetRow[]) : [];
          const seasonMonths = parseMonthArray(json?.settings?.season_months);
          const offseasonMonths = parseMonthArray(json?.settings?.offseason_months);
          const target = pickTrainingVolumeTarget(currentHandicap, rows);
          const objective = objectiveForMonth(target, seasonMonths, offseasonMonths, month);
          return { rows, objective };
        })
      );

      const best = responses
        .filter((x): x is { rows: TrainingVolumeTargetRow[]; objective: number } => Boolean(x))
        .sort((a, b) => b.objective - a.objective)[0];

      setTrainingVolumeRows(best?.rows ?? []);
    } catch {
      setTrainingVolumeRows([]);
    }
  }

  async function load() {
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const { data: userRes, error: userErr } = await supabase.auth.getUser();
      if (userErr || !userRes.user) {
        setError(t("playerProfile.error.invalidSession"));
        return;
      }

      const uid = userRes.user.id;
      setUserId(uid);
      setEmail(normalizeDisplayEmail(userRes.user.email));
      let effectiveRole: "player" | "parent" = "player";

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token ?? "";
      if (token) {
        const meRes = await fetch("/api/auth/me", {
          method: "GET",
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const meJson = await meRes.json().catch(() => ({}));
        const role = meRes.ok ? String(meJson?.membership?.role ?? "player") : "player";
        const childrenRes = await fetch("/api/parent/children", {
          method: "GET",
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const childrenJson = await childrenRes.json().catch(() => ({}));
        const hasChildren = Array.isArray(childrenJson?.children) && childrenJson.children.length > 0;
        effectiveRole = role === "parent" || hasChildren ? "parent" : "player";
        setViewerRole(effectiveRole);

        const customFieldsRes = await fetch("/api/profile/custom-fields", {
          method: "GET",
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const customFieldsJson = await customFieldsRes.json().catch(() => ({}));
        if (!customFieldsRes.ok) {
          setError(String(customFieldsJson?.error ?? "Impossible de charger les champs personnalisés du profil."));
        } else {
          const memberships = Array.isArray(customFieldsJson?.memberships) ? customFieldsJson.memberships : [];
          setCustomFieldGroups(
            memberships.filter(
              (membership): membership is ProfileCustomFieldGroup =>
                membership &&
                typeof membership === "object" &&
                membership.role === effectiveRole &&
                Array.isArray(membership.fields)
            )
          );
        }
      } else {
        setViewerRole("player");
        setCustomFieldGroups([]);
      }

      // profile
      const profRes = await supabase
        .from("profiles")
        .select(
          [
            "id",
            "first_name",
            "last_name",
            "nationality",
            "username",
            "phone",
            "birth_date",
            "sex",
            "handedness",
            "handicap",
            "address",
            "postal_code",
            "city",
            "avs_no",
            "avatar_url",
          ].join(",")
        )
        .eq("id", uid)
        .maybeSingle();

      if (profRes.error) {
        setError(profRes.error.message);
        return;
      }

      const row = (profRes.data ?? null) as unknown as ProfileRow | null;
      setFirstName(row?.first_name ?? "");
      setLastName(row?.last_name ?? "");
      setNationality(normalizeNationality(row?.nationality) ?? row?.nationality ?? "");
      setUsername(row?.username ?? "");
      setPhone(row?.phone ?? "");

      setBirthDate(row?.birth_date ?? "");
      setSex(row?.sex ?? "");

      setHandedness(row?.handedness ?? "");

      setHandicap(row?.handicap == null ? "" : String(row.handicap));

      setAddress(row?.address ?? "");
      setPostalCode(row?.postal_code ?? "");
      setCity(row?.city ?? "");

      setAvsNo(row?.avs_no ?? "");

      setAvatarDbUrl(row?.avatar_url ?? null);

      setAvatarRefreshKey(Date.now());

      if (effectiveRole === "player" && token) {
        await loadHandicapHistory(token);
      } else {
        setHandicapHistory([]);
        resetHandicapForm();
      }

      const memRes = await supabase
        .from("club_members")
        .select("club_id")
        .eq("user_id", uid)
        .eq("is_active", true);

      if (!memRes.error) {
        const cids = ((memRes.data ?? []) as ClubMember[])
          .map((m) => m.club_id)
          .filter(Boolean);

        if (effectiveRole === "player" && token) {
          await loadTrainingVolumeLabels(token, cids, uid, row?.handicap ?? null);
        } else {
          setTrainingVolumeRows([]);
        }

        if (cids.length > 0) {
          const clubsRes = await supabase.from("organizations").select("id,name,org_type").in("id", cids);
          if (!clubsRes.error) setClubs((clubsRes.data ?? []) as Club[]);
          else setClubs(cids.map((id) => ({ id, name: null, org_type:"club" })));
        } else {
          setClubs([]);
        }
      } else {
        setClubs([]);
        setTrainingVolumeRows([]);
      }
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Impossible de charger le profil."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    return () => {
      // cleanup when unmount (if crop src is a blob URL)
      if (cropImageSrc?.startsWith("blob:")) URL.revokeObjectURL(cropImageSrc);
      if (saveFlashTimeoutRef.current != null) window.clearTimeout(saveFlashTimeoutRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function parseHandicap(): number | null {
    const v = handicap.trim();
    if (v === "") return null;
    if (v.toUpperCase() === "AP") return null;
    const n = Number(v);
    if (Number.isNaN(n)) return null;
    return n;
  }

  async function save() {
    if (!userId) return;

    setBusy(true);
    setError(null);
    setInfo(null);

    const authUserRes = await supabase.auth.getUser();
    const currentEmail = normalizeDisplayEmail(authUserRes.data.user?.email);
    const nextEmail = normalizeEmailInput(email);

    if (nextEmail && !nextEmail.includes("@")) {
      setError("Adresse e-mail invalide.");
      setBusy(false);
      return;
    }

    const upsertPayload: Partial<ProfileRow> & { id: string } = {
      id: userId,
      ...(viewerRole === "parent" ? { first_name: firstName.trim() || null, last_name: lastName.trim() || null } : {}),
      phone: phone.trim() || null,
      nationality: nationality.trim() || null,
      address: address.trim() || null,
      postal_code: postalCode.trim() || null,
      city: city.trim() || null,
    };

    if (viewerRole === "player") {
      upsertPayload.sex = sex.trim() || null;
      upsertPayload.handedness = handedness || null;
      upsertPayload.avs_no = avsNo.trim() || null;
    }

    const { error } = await supabase
      .from("profiles")
      .upsert(upsertPayload, { onConflict: "id" });

    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }

    if (nextEmail && nextEmail !== currentEmail) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token ?? "";
      const emailRes = await fetch("/api/auth/update-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email: nextEmail }),
      });
      const emailJson = await emailRes.json().catch(() => ({}));
      if (!emailRes.ok) {
        setError(String(emailJson?.error ?? "Erreur mise à jour e-mail"));
        setBusy(false);
        return;
      }
      setEmail(nextEmail);
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token ?? "";
    const editableCustomFieldUpdates = customFieldGroups
      .map((group) => ({
        member_id: group.member_id,
        values: Object.fromEntries(
          group.fields
            .filter((field) => field.editable_in_profile)
            .map((field) => [field.id, field.value ?? null])
        ),
      }))
      .filter((group) => Object.keys(group.values).length > 0);

    if (token && editableCustomFieldUpdates.length > 0) {
      const customFieldsRes = await fetch("/api/profile/custom-fields", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ updates: editableCustomFieldUpdates }),
      });
      const customFieldsJson = await customFieldsRes.json().catch(() => ({}));
      if (!customFieldsRes.ok) {
        setError(String(customFieldsJson?.error ?? "Impossible d’enregistrer les champs personnalisés."));
        setBusy(false);
        return;
      }
    }

    if (newPassword.trim()) {
      if (!isValidPassword(newPassword)) {
        setError("Le mot de passe doit contenir au moins 6 caractères, une majuscule et un caractère spécial.");
        setBusy(false);
        return;
      }
      if (newPassword !== confirmPassword) {
        setError("Les mots de passe ne correspondent pas.");
        setBusy(false);
        return;
      }

      const { error: authError } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (authError) {
        setError(translateAuthMessage(authError.message));
        setBusy(false);
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
    }

    setSaveFlash(true);
    if (saveFlashTimeoutRef.current != null) window.clearTimeout(saveFlashTimeoutRef.current);
    saveFlashTimeoutRef.current = window.setTimeout(() => {
      setSaveFlash(false);
      saveFlashTimeoutRef.current = null;
    }, 2000);
    setBusy(false);
  }

  function beginEditHandicapEntry(entry: HandicapHistoryEntry) {
    setHandicapFormMode("edit");
    setEditingHandicapEntryId(entry.id);
    setHandicapEffectiveDate(entry.effective_date);
    setHandicapValueInput(String(entry.value));
    setHandicapNote(entry.note ?? "");
  }

  async function submitHandicapEntry() {
    if (!userId || viewerRole !== "player" || handicapHistoryBusy) return;

    const effectiveDate = handicapEffectiveDate.trim();
    const value = handicapValueInput.trim().replace(",", ".");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
      setError("Date d'effet invalide.");
      return;
    }
    if (value === "" || Number.isNaN(Number(value))) {
      setError("Handicap invalide.");
      return;
    }

    setHandicapHistoryBusy(true);
    setError(null);
    setInfo(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token ?? "";
      const url =
        handicapFormMode === "edit" && editingHandicapEntryId
          ? `/api/player/handicap-history/${encodeURIComponent(editingHandicapEntryId)}`
          : "/api/player/handicap-history";
      const method = handicapFormMode === "edit" ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          effective_date: effectiveDate,
          value,
          note: handicapNote,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(json?.error ?? "Impossible d'enregistrer l'entrée."));
      const entries = Array.isArray(json?.entries) ? (json.entries as HandicapHistoryEntry[]) : [];
      applyHandicapEntries(entries);
      if(!entries.length)setCanEditHandicap(false);
      resetHandicapForm();
      setInfo(handicapFormMode === "edit" ? "Entrée de handicap modifiée." : "Entrée de handicap ajoutée.");
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Impossible d'enregistrer l'entrée."));
    } finally {
      setHandicapHistoryBusy(false);
    }
  }

  async function deleteHandicapEntry(entryId: string) {
    if (!userId || viewerRole !== "player" || handicapHistoryBusy) return;
    if (typeof window !== "undefined" && !window.confirm("Supprimer cette entrée de handicap ?")) return;

    setHandicapHistoryBusy(true);
    setError(null);
    setInfo(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token ?? "";
      const res = await fetch(`/api/player/handicap-history/${encodeURIComponent(entryId)}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(json?.error ?? "Impossible de supprimer l'entrée."));
      const entries = Array.isArray(json?.entries) ? (json.entries as HandicapHistoryEntry[]) : [];
      applyHandicapEntries(entries);
      if(!entries.length)setCanEditHandicap(false);
      if (editingHandicapEntryId === entryId) resetHandicapForm();
      setInfo("Entrée de handicap supprimée.");
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Impossible de supprimer l'entrée."));
    } finally {
      setHandicapHistoryBusy(false);
    }
  }

  function openFilePicker() {
    if (loading || avatarBusy || !userId) return;
    setError(null);
    setInfo(null);
    setPhotoActionsOpen(false);
    fileInputRef.current?.click();
  }

  async function onPickAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (!file || !userId) return;

    setError(null);
    setInfo(null);

    if (!isAllowedImage(file)) {
      setError(t("playerProfile.error.unsupportedFormat"));
      return;
    }

    // 4MB limit (ajuste si tu veux)
    if (file.size > 4 * 1024 * 1024) {
      setError(t("playerProfile.error.imageTooLarge"));
      return;
    }

    // open crop modal
    if (cropImageSrc?.startsWith("blob:")) URL.revokeObjectURL(cropImageSrc);
    const src = URL.createObjectURL(file);
    setCropImageSrc(src);
    setCropOpen(true);
  }

  async function uploadAvatarBlob(blob: Blob) {
    if (!userId) return false;

    setError(null);
    setInfo(null);
    setAvatarBusy(true);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token ?? "";
      if (!token) throw new Error("Session invalide.");

      const formData = new FormData();
      formData.append("image", new File([blob], "avatar.jpg", { type: "image/jpeg" }));
      const response = await fetch("/api/profile/avatar", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(String(json?.error ?? t("playerProfile.error.avatarUpload")));
      const publicUrl = String(json?.avatar_url ?? "").trim();
      if (!publicUrl) throw new Error(t("playerProfile.error.avatarUpload"));

      setAvatarDbUrl(publicUrl);

      // ✅ REFRESH: bump de la clé juste après succès => l'image se recharge tout de suite
      setAvatarRefreshKey(Date.now());

      setInfo(t("playerProfile.photoUpdated"));
      return true;
    } catch (err: unknown) {
      setError(toErrorMessage(err, t("playerProfile.error.avatarUpload")));
      return false;
    } finally {
      setAvatarBusy(false);
    }
  }

  async function removeAvatar() {
    if (!userId || loading || avatarBusy) return;
    setError(null);
    setInfo(null);
    setAvatarBusy(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token ?? "";
      if (!token) throw new Error("Session invalide.");
      const response = await fetch("/api/profile/avatar", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(String(json?.error ?? "Impossible de supprimer la photo de profil."));

      setAvatarDbUrl(null);
      setAvatarRefreshKey(Date.now());
      setPhotoActionsOpen(false);
      setInfo(t("playerProfile.photoRemoved"));
    } catch (err: unknown) {
      setError(toErrorMessage(err, "Impossible de supprimer la photo de profil."));
    } finally {
      setAvatarBusy(false);
    }
  }

  const handicapNumber = parseHandicap();
  const handicapLevelLabel = useMemo(() => {
    return (value: number) => pickTrainingVolumeTarget(value, trainingVolumeRows)?.level_label ?? "—";
  }, [trainingVolumeRows]);
  const juniorCategory = useMemo(
    () => (birthDate ? getJuniorCategory(birthDate) : "—"),
    [birthDate]
  );
  const showOrganizationLabelInCustomFields = customFieldGroups.length > 1;
  const customFieldSections = ([
    {
      key: "player",
      title: "Paramètres du joueur",
      groups: customFieldGroups
        .map((group) => ({ ...group, fields: group.fields.filter((field) => field.scope === "permanent") }))
        .filter((group) => group.fields.length > 0),
    },
    {
      key: "season",
      title: "Paramètres de saison",
      groups: customFieldGroups
        .map((group) => ({ ...group, fields: group.fields.filter((field) => field.scope === "season") }))
        .filter((group) => group.fields.length > 0),
    },
  ] as const).filter((section) => section.groups.length > 0);

  return (
    <div className="player-dashboard-bg">
      <div className={`app-shell player-profile-page ${styles.page}`}>
        <PlayerBreadcrumb items={[{ label: "Player", href: "/player" }, { label: t("common.profile") }]} />
        <header className={styles.pageHeading}>
          <div>
          <h1>{t("common.profile")}</h1>
          <p>Gère tes informations personnelles et ton historique sportif.</p>
          </div>
          <button className={`cta-green ${styles.topSaveButton}`} type="button" onClick={save}
            disabled={loading || !userId || !canSave}>
            <Save size={16} aria-hidden="true" />{busy ? t("playerProfile.saving") : saveFlash ? "Profil enregistré !" : "Enregistrer le profil"}
          </button>
        </header>
        <div className={styles.identityCard}>
          <button
            className={styles.avatarButton}
            type="button"
            aria-label={t("playerProfile.editPhoto")}
            aria-haspopup="dialog"
            onClick={() => { setError(null); setPhotoActionsOpen(true); }}
            disabled={loading || avatarBusy || !userId}
          >
            <span className={styles.avatar} aria-busy={loading}>
              {loading ? null : avatarDbUrl ? (
                <NextImage src={avatarUrl} alt="" fill sizes="(max-width: 760px) 132px, 82px" unoptimized />
              ) : (
                <span className={styles.avatarFallback}>{getInitials(firstName, lastName)}</span>
              )}
            </span>
            <span className={styles.photoEditBadge} aria-hidden="true"><Pencil size={17} /></span>
          </button>

          {photoActionsOpen && (
            <AccessibleDialog portal label={t("playerProfile.photo")} className={styles.photoDialog}
              onClose={() => { if (!avatarBusy) setPhotoActionsOpen(false); }}>
              <h2>{t("playerProfile.photo")}</h2>
              <div className={styles.photoActions}>
                <button type="button" className={styles.photoAction} onClick={openFilePicker} disabled={avatarBusy}>
                  <Camera size={19} aria-hidden="true" />
                  {t(avatarDbUrl ? "playerProfile.changePhoto" : "playerProfile.addPhoto")}
                </button>
                {avatarDbUrl && <>
                  <button type="button" className={styles.photoAction} disabled={avatarBusy} onClick={() => {
                    setPhotoActionsOpen(false);
                    setCropImageSrc(avatarUrl);
                    setCropOpen(true);
                  }}>
                    <Pencil size={19} aria-hidden="true" />{t("playerProfile.cropTitle")}
                  </button>
                  <button type="button" className={`${styles.photoAction} ${styles.photoActionDanger}`}
                    onClick={() => void removeAvatar()} disabled={avatarBusy}>
                    <Trash2 size={19} aria-hidden="true" />{t("playerProfile.removePhoto")}
                  </button>
                </>}
                {error && <div role="alert" className={styles.errorAlert}>{error}</div>}
                <button type="button" className="btn" onClick={() => setPhotoActionsOpen(false)} disabled={avatarBusy}>
                  {t("common.cancel")}
                </button>
              </div>
            </AccessibleDialog>
          )}

          {/* input hidden */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            style={{ display: "none" }}
            onChange={onPickAvatar}
          />

          {/* Crop modal */}
          <CropAvatarModal
            open={cropOpen}
            imageSrc={cropImageSrc}
            busy={avatarBusy}
            error={error}
            onClose={() => {
              setCropOpen(false);
              if (cropImageSrc?.startsWith("blob:")) URL.revokeObjectURL(cropImageSrc);
              setCropImageSrc(null);
            }}
            onConfirm={uploadAvatarBlob}
          />

          <div className={styles.identityContent}>
            <div className={styles.identityTitle}>
              {loading ? "…" : [firstName.trim(), lastName.trim()].filter(Boolean).join(" ") || t("common.profile")}
            </div>
            {!loading && viewerRole === "player" && birthDate && (
              <div className={styles.identityBirth}>
                <time dateTime={birthDate}>{formatShortDate(birthDate)}</time> ({juniorCategory})
              </div>
            )}
            <div className={styles.identityMeta}>
              {viewerRole === "player" ? <span>Handicap {typeof handicapNumber === "number" ? handicapNumber.toFixed(1) : "—"}</span> : <span><UserRound size={14} />Parent</span>}
              <span>{heroClubLine}</span>
            </div>
          </div>
        </div>

        {error && <div className={styles.errorAlert}>{error}</div>}

        {info && <div className={styles.successAlert}>{info}</div>}

        <section className={styles.profileContent}>
          <div className={styles.contentHeading}><div><span>Mon compte</span><h2>Informations personnelles</h2></div></div>

          <div className={styles.cardGrid}>
            {loading ? (
              <ProfileSkeleton />
            ) : (
              <>
                <SectionCard title={t("playerProfile.identity")} icon={<UserRound size={17} />} wide>
                  {viewerRole === "parent" && (
                    <div className="grid-2">
                      <Field label={t("playerProfile.firstName")}>
                        <input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                      </Field>

                      <Field label={t("playerProfile.lastName")}>
                        <input value={lastName} onChange={(e) => setLastName(e.target.value)} />
                      </Field>
                    </div>
                  )}

                  <Field label={t("playerProfile.nationality")}>
                    <select aria-label={t("playerProfile.nationality")}
                      value={nationality} onChange={(e) => setNationality(e.target.value)}>
                      <option value="">{t("playerProfile.nationalityUnset")}</option>
                      {nationality && !normalizeNationality(nationality) && <option value={nationality}>{nationality}</option>}
                      {countries.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
                    </select>
                  </Field>

                  {viewerRole === "player" && (
                    <>
                      <div className="grid-2">
                        <Field label={t("playerProfile.sex")}>
                          <select value={sex} onChange={(e) => setSex(e.target.value)}>
                            <option value="">—</option>
                            <option value="male">{t("playerProfile.sexMale")}</option>
                            <option value="female">{t("playerProfile.sexFemale")}</option>
                            <option value="other">{t("playerProfile.sexOther")}</option>
                          </select>
                        </Field>

                        <Field label={t("playerProfile.handedness")}>
                          <select
                            value={handedness}
                            onChange={(e) => setHandedness(e.target.value as "right" | "left" | "")}
                          >
                            <option value="">—</option>
                            <option value="right">{t("playerProfile.handednessRight")}</option>
                            <option value="left">{t("playerProfile.handednessLeft")}</option>
                          </select>
                        </Field>
                      </div>

                    </>
                  )}
                </SectionCard>

                {viewerRole === "player" ? (
                  <SectionCard title="Historique du handicap" icon={<Gauge size={17} />} wide>
                    <div className={styles.handicapSection}>
                      <StaticField
                        label="Handicap actuel"
                        value={typeof handicapNumber === "number" ? handicapNumber.toFixed(1) : ""}
                      />

                      {canEditHandicap ? <>
                      <div className={styles.helperText}>
                        Gère ici les évolutions de ton handicap dans le temps. La valeur actuelle du profil est calculée depuis l&apos;entrée active la plus récente.
                      </div>

                      <div className="grid-2">
                        <Field label="Date d'effet">
                          <input
                            type="date"
                            value={handicapEffectiveDate}
                            onChange={(e) => setHandicapEffectiveDate(e.target.value)}
                            disabled={handicapHistoryBusy}
                          />
                        </Field>

                        <Field label="Handicap">
                          <input
                            inputMode="decimal"
                            placeholder="ex: 16.2"
                            value={handicapValueInput}
                            onChange={(e) => setHandicapValueInput(e.target.value)}
                            disabled={handicapHistoryBusy}
                          />
                        </Field>
                      </div>

                      <Field label="Note">
                        <input
                          value={handicapNote}
                          onChange={(e) => setHandicapNote(e.target.value)}
                          placeholder="Optionnel"
                          disabled={handicapHistoryBusy}
                        />
                      </Field>

                      <div className={styles.inlineActions}>
                        <button
                          className="btn"
                          type="button"
                          onClick={() => void submitHandicapEntry()}
                          disabled={handicapHistoryBusy}
                        >
                          {handicapHistoryBusy
                            ? "Enregistrement..."
                            : handicapFormMode === "edit"
                              ? "Modifier l'entrée"
                              : "Ajouter une entrée"}
                        </button>
                        <button
                          className="btn"
                          type="button"
                          aria-expanded={showHandicapHistory}
                          onClick={() => setShowHandicapHistory((current) => !current)}
                        >
                          <History size={15} />
                          {showHandicapHistory ? "Masquer l’historique" : "Afficher l’historique"}
                        </button>
                        {handicapFormMode === "edit" ? (
                          <button className="btn" type="button" onClick={resetHandicapForm} disabled={handicapHistoryBusy}>
                            Annuler
                          </button>
                        ) : null}
                      </div>

                      </> : <><p>Ton club enregistre ton premier handicap.</p><button type="button" className="btn" onClick={()=>setShowHandicapHistory(v=>!v)}>{showHandicapHistory?"Masquer":"Afficher"} l’historique</button></>}
                      {showHandicapHistory && handicapHistoryLoading ? (
                        <div className={styles.emptyState}>Chargement de l&apos;historique...</div>
                      ) : showHandicapHistory && handicapHistory.length === 0 ? (
                        <div className={styles.emptyState}>Aucune entrée pour le moment.</div>
                      ) : showHandicapHistory ? (
                        <div className={styles.handicapHistory}>
                          {handicapHistory.map((entry, index) => {
                            const nextEntry = handicapHistory[index - 1] ?? null;
                            const previousEntry = handicapHistory[index + 1] ?? null;
                            const dateRange = formatDateRange(entry.effective_date, nextEntry?.effective_date ?? null);
                            const trend =
                              previousEntry == null
                                ? null
                                : entry.value < previousEntry.value
                                  ? "improving"
                                  : entry.value > previousEntry.value
                                    ? "worsening"
                                    : "stable";
                            return (
                              <div
                                key={entry.id}
                                className={styles.handicapEntry}
                              >
                                <div className={styles.handicapEntryRow}>
                                  <div className={styles.handicapEntryContent}>
                                    <div className={styles.handicapDates}>
                                      {dateRange.isOpenEnded
                                        ? `du ${dateRange.fromLabel} à ${dateRange.toLabel}`
                                        : `du ${dateRange.fromLabel} au ${dateRange.toLabel}`}
                                    </div>
                                    <div className={styles.handicapLevel}>
                                      {handicapLevelLabel(entry.value)}
                                    </div>
                                    <div className={styles.handicapValue}>
                                      <span>{`HCP ${entry.value.toFixed(1)}`}</span>
                                      {trend === "improving" ? (
                                        <ArrowDown size={15} color="#16a34a" aria-label="Handicap en amélioration" />
                                      ) : null}
                                      {trend === "worsening" ? (
                                        <ArrowUp size={15} color="#dc2626" aria-label="Handicap en hausse" />
                                      ) : null}
                                    </div>
                                    {entry.note ? (
                                      <div className={styles.handicapNote}>{entry.note}</div>
                                    ) : null}
                                  </div>
                                  {canEditHandicap && <div className={styles.entryActions}>
                                    <button
                                      className="btn"
                                      type="button"
                                      onClick={() => beginEditHandicapEntry(entry)}
                                      disabled={handicapHistoryBusy}
                                      title="Modifier"
                                      aria-label="Modifier"
                                    >
                                      <Pencil size={14} />
                                    </button>
                                    <button
                                      className="btn btn-danger soft"
                                      type="button"
                                      onClick={() => void deleteHandicapEntry(entry.id)}
                                      disabled={handicapHistoryBusy}
                                      title="Supprimer"
                                      aria-label="Supprimer"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  </SectionCard>
                ) : null}

                <SectionCard title={t("playerProfile.contactAndAddress")} icon={<ContactRound size={17} />} wide>
                  <div className="grid-2">
                    <Field label={t("playerProfile.phone")}>
                      <input value={phone} onChange={(e) => setPhone(e.target.value)} />
                    </Field>

                    <Field label={t("playerProfile.emailLogin")}>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                      />
                    </Field>
                  </div>

                  {viewerRole === "parent" ? (
                    <StaticField label="Username" value={username} />
                  ) : null}

                  <Field label={t("playerProfile.address")}>
                    <input value={address} onChange={(e) => setAddress(e.target.value)} />
                  </Field>

                  <div className="grid-2">
                    <Field label={t("playerProfile.postalCode")}>
                      <input value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
                    </Field>

                    <Field label={t("playerProfile.city")}>
                      <input value={city} onChange={(e) => setCity(e.target.value)} />
                    </Field>
                  </div>
                </SectionCard>

                {customFieldSections.map((section) => (
                  <SectionCard key={section.key} title={section.title} icon={<Building2 size={17} />} wide>
                    <div className={styles.organizationGroups}>
                      {section.groups.map((group) => (
                        <div key={group.member_id} className={styles.organizationGroup}>
                          {showOrganizationLabelInCustomFields || (section.key === "season" && group.season_name) ? (
                            <div className={styles.organizationName}>
                              {showOrganizationLabelInCustomFields ? group.club_name : null}
                              {showOrganizationLabelInCustomFields && section.key === "season" && group.season_name ? " · " : null}
                              {section.key === "season" ? group.season_name : null}
                            </div>
                          ) : null}
                          <div className="grid-2">
                            {group.fields.map((field) => (
                              field.editable_in_profile ? (
                                <Field key={`${group.member_id}-${field.id}`} label={field.label} className={field.field_type === "long_text" ? styles.fullWidthField : undefined}>
                                  <ProfileCustomFieldControl field={field} name={`${group.member_id}-${field.id}`} disabled={!field.editable_in_profile} yes="Oui" no="Non"
                                    onChange={(value) => setCustomFieldGroups((previous) => previous.map((currentGroup) => currentGroup.member_id !== group.member_id ? currentGroup : {
                                      ...currentGroup, fields: currentGroup.fields.map((currentField) => currentField.id !== field.id ? currentField : { ...currentField, value }),
                                    }))} />
                                </Field>
                              ) : (
                                <StaticField
                                  key={`${group.member_id}-${field.id}`}
                                  label={field.label}
                                  value={profileCustomFieldDisplayValue(field, field.value)}
                                  className={field.field_type === "long_text" ? styles.fullWidthField : undefined}
                                />
                              )
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </SectionCard>
                ))}

                {(viewerRole === "player" || viewerRole === "parent") ? (
                  <SectionCard title="Mot de passe" icon={<KeyRound size={17} />}>
                    <p className={styles.helperText}>Au moins 6 caractères, une majuscule et un caractère spécial.</p>
                    <Field label="Nouveau mot de passe">
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        autoComplete="new-password"
                        minLength={6}
                      />
                    </Field>

                    <Field label="Confirmer le mot de passe">
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        minLength={6}
                      />
                    </Field>
                  </SectionCard>
                ) : null}

                <SectionCard title={t("playerProfile.applicationSettings")} icon={<Settings size={17} />} wide>
                  <div className={styles.field}>
                    <label htmlFor="player-interface-language">{t("common.language")}</label>
                    <select
                      id="player-interface-language"
                      value={locale}
                      onChange={(event) => setLocale(event.target.value as AppLocale)}
                    >
                      <option value="fr">Français</option>
                      <option value="en">English</option>
                      <option value="de">Deutsch</option>
                      <option value="it">Italiano</option>
                    </select>
                  </div>
                  <TrainingDurationSettings />
                  <BiometricLockSettings />
                </SectionCard>

                {viewerRole === "player" ? (
                  <SectionCard title={t("playerProfile.administrative")} icon={<ShieldCheck size={17} />} wide>
                    <Field label={t("playerProfile.avsNo")}>
                      <input value={avsNo} onChange={(e) => setAvsNo(e.target.value)} />
                    </Field>
                    <div className={styles.cardActions}>
                      <button
                        className="cta-green"
                        type="button"
                        onClick={save}
                        disabled={!canSave}
                      >
                        <Save size={16} />{busy ? t("playerProfile.saving") : saveFlash ? "Profil enregistré !" : "Enregistrer le profil"}
                      </button>
                    </div>
                  </SectionCard>
                ) : null}

                {viewerRole === "parent" ? <div className={styles.saveBar}>
                  <button
                    className="cta-green"
                    type="button"
                    onClick={save}
                    disabled={!canSave}
                  >
                    <Save size={16} />{busy ? t("playerProfile.saving") : saveFlash ? "Profil enregistré !" : "Enregistrer le profil"}
                  </button>
                </div> : null}
              </>
            )}
          </div>

          {/* ✅ Logout supprimé */}
        </section>

        <SectionCard title="Documents et données personnelles" icon={<ShieldCheck size={17} aria-hidden="true" />}>
          <ProfileLegalDocuments />
        </SectionCard>

        <div style={{ height: 12 }} />
      </div>
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`${styles.field} ${className ?? ""}`}>
      <label>{label}</label>
      {children}
    </div>
  );
}

function StaticField({ label, value, className }: { label: string; value: string | null | undefined; className?: string }) {
  return (
    <div className={`${styles.field} ${className ?? ""}`}>
      <label>{label}</label>
      <div className={styles.staticValue}>{staticDisplayValue(value)}</div>
    </div>
  );
}

function SectionCard({ title, icon, wide = false, children }: { title: string; icon: React.ReactNode; wide?: boolean; children: React.ReactNode }) {
  return (
    <article className={`${styles.sectionCard} ${wide ? styles.wideCard : ""}`}>
      <header className={styles.sectionCardHeader}><span>{icon}</span><h3>{title}</h3></header>
      <div className={styles.sectionCardBody}>{children}</div>
    </article>
  );
}

function ProfileSkeleton() {
  const cards = [
    { key: "identity", wide: true, tall: true, fields: 5 },
    { key: "handicap", wide: true, tall: true, fields: 4 },
    { key: "contact", wide: true, fields: 5 },
    { key: "organization", wide: true, fields: 3 },
    { key: "password", fields: 3 },
    { key: "administrative", wide: true, fields: 3 },
  ];

  return (
    <div className={styles.skeletonGrid} aria-label="Chargement du profil" aria-busy="true">
      {cards.map((card) => (
        <div
          className={`${styles.skeletonCard} ${card.wide ? styles.wideCard : ""} ${card.tall ? styles.skeletonTall : ""}`}
          key={card.key}
          aria-hidden="true"
        >
          {Array.from({ length: card.fields }, (_, index) => <span key={index} />)}
        </div>
      ))}
    </div>
  );
}

/* =========================
   Crop Modal + Helpers
   ========================= */

type CropAvatarModalProps = {
  open: boolean;
  imageSrc: string | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (blob: Blob) => Promise<boolean>;
};

function CropAvatarModal({ open, imageSrc, busy, error, onClose, onConfirm }: CropAvatarModalProps) {
  const { t } = useI18n();
  const [preparing, setPreparing] = useState(false);
  const [cropError, setCropError] = useState<string | null>(null);
  const disabled = busy || preparing;
  const [crop, setCrop] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  function handleClose() {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
    setCropError(null);
    onClose();
  }

  if (!open || !imageSrc) return null;

  return (
    <AccessibleDialog portal label={t("playerProfile.cropTitle")} className={`${styles.photoDialog} ${styles.cropDialog}`}
      onClose={() => { if (!disabled) handleClose(); }}>
      <h2>{t("playerProfile.cropTitle")}</h2>
      <div className={styles.cropViewport} style={{ pointerEvents: disabled ? "none" : "auto" }}>
        <Cropper image={imageSrc} crop={crop} zoom={zoom} aspect={1} cropShape="round" showGrid={false}
          onCropChange={setCrop} onZoomChange={setZoom}
          onCropComplete={(_, areaPixels) => setCroppedAreaPixels(areaPixels)} />
      </div>
      <div className={styles.cropControls}>
        <label className={styles.cropZoom}>
          {t("playerProfile.zoom")}
          <input type="range" min={1} max={3} step={0.01} value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))} disabled={disabled} />
        </label>
        {(cropError || error) && <div role="alert" className={styles.errorAlert}>{cropError || error}</div>}
        <div className={styles.cropButtons}>
          <button type="button" onClick={handleClose} disabled={disabled} className="btn">{t("common.cancel")}</button>
          <button type="button" disabled={disabled || !croppedAreaPixels} className="btn"
            onClick={async () => {
              if (!croppedAreaPixels || disabled) return;
              setPreparing(true);
              setCropError(null);
              try {
                const blob = await getCroppedImageBlob(imageSrc, croppedAreaPixels);
                if (await onConfirm(blob)) handleClose();
              } catch (err: unknown) {
                setCropError(toErrorMessage(err, t("playerProfile.error.avatarUpload")));
              } finally {
                setPreparing(false);
              }
            }}>
            {disabled ? t("playerProfile.saving") : t("playerProfile.validate")}
          </button>
        </div>
        <p className={styles.helperText}>{t("playerProfile.cropHint")}</p>
      </div>
    </AccessibleDialog>
  );
}

async function getCroppedImageBlob(
  imageSrc: string,
  cropPixels: { x: number; y: number; width: number; height: number }
) {
  const img = await loadImage(imageSrc);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported.");

  const outSize = 512;
  canvas.width = outSize;
  canvas.height = outSize;

  ctx.drawImage(
    img,
    cropPixels.x,
    cropPixels.y,
    cropPixels.width,
    cropPixels.height,
    0,
    0,
    outSize,
    outSize
  );

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error("Cannot generate cropped image."));
        resolve(blob);
      },
      "image/jpeg",
      0.9
    );
  });
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
