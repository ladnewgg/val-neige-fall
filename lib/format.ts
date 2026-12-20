import type { Confidence, Difficulty, Status } from "./model";

export const STATUS_COLOR: Record<Status, string> = {
  ok: "#10b981",
  watch: "#f59e0b",
  critical: "#ef4444",
};

/** Libellés de la légende (les seuls endroits où ces mots apparaissent). */
export const STATUS_LABEL: Record<Status, string> = {
  ok: "OK",
  watch: "À surveiller",
  critical: "Critique",
};

/** Formulations longues, pour les panneaux de détail. */
export const STATUS_PHRASE: Record<Status, string> = {
  ok: "Enneigement suffisant",
  watch: "Vigilance",
  critical: "Enneigement insuffisant",
};

export const STATUS_RANGE: Record<Status, string> = {
  ok: "≥ 40 cm",
  watch: "20 – 40 cm",
  critical: "< 20 cm",
};

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  high: "élevée",
  medium: "moyenne",
  low: "faible",
};

export const CONFIDENCE_COLOR: Record<Confidence, string> = {
  high: "#10b981",
  medium: "#f59e0b",
  low: "#ef4444",
};

export const DIFFICULTY: Record<Difficulty, { label: string; color: string }> = {
  green: { label: "Verte", color: "#16a34a" },
  blue: { label: "Bleue", color: "#2563eb" },
  red: { label: "Rouge", color: "#dc2626" },
  black: { label: "Noire", color: "#111827" },
};

export const SOURCE_COLORS = ["#4f46e5", "#0ea5e9", "#d946ef", "#64748b", "#14b8a6"];

const DAYS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const DAYS_LONG = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

// La station est dans les Alpes françaises et la période couverte est en hiver :
// heure locale = UTC+1 (CET). Formatage manuel pour un rendu identique serveur/navigateur.
const LOCAL_OFFSET_MS = 3_600_000;

function local(ms: number) {
  const d = new Date(ms + LOCAL_OFFSET_MS);
  return {
    dow: d.getUTCDay(),
    day: d.getUTCDate(),
    month: d.getUTCMonth(),
    hour: d.getUTCHours(),
  };
}

export function hourMs(startMs: number, n: number) {
  return startMs + n * 3_600_000;
}

/** « jeu. 7 janv. » */
export function fmtDay(ms: number) {
  const l = local(ms);
  return `${DAYS[l.dow]} ${l.day} ${MONTHS[l.month]}`;
}

/** « 14 h » */
export function fmtHour(ms: number) {
  return `${String(local(ms).hour).padStart(2, "0")} h`;
}

export function fmtDateTime(ms: number) {
  return `${fmtDay(ms)} · ${fmtHour(ms)}`;
}

export function fmtDateTimeLong(ms: number) {
  const l = local(ms);
  return `${DAYS_LONG[l.dow]} ${l.day} ${MONTHS[l.month]} à ${l.hour} h`;
}

export function localHour(ms: number) {
  return local(ms).hour;
}

/** Nombre à la française : 1 234,5 */
export function fmtNum(x: number, digits = 0) {
  const s = Math.abs(x).toFixed(digits).replace(".", ",");
  const [int, dec] = s.split(",");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return (x < 0 && Number(s.replace(",", ".")) !== 0 ? "−" : "") + grouped + (dec ? "," + dec : "");
}

export function fmtSigned(x: number, digits = 0) {
  const r = Number(x.toFixed(digits));
  return (r > 0 ? "+" : "") + fmtNum(r, digits);
}

const CARDINALS = ["Nord", "Nord-Est", "Est", "Sud-Est", "Sud", "Sud-Ouest", "Ouest", "Nord-Ouest"];
const CARDINALS_SHORT = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];

export function cardinal(deg: number, short = false) {
  const i = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return short ? CARDINALS_SHORT[i] : CARDINALS[i];
}
