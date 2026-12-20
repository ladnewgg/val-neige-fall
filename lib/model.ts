// Modèle d'enneigement par tronçon — implémentation exacte de la spécification.
// Module pur (aucune dépendance serveur) : réutilisable côté client.

export const Z_REF = 2000;
export const LAPSE = 0.0065;
export const OROG = 0.0008;
export const RAIN_T = 1.0;
export const WIND_MIN = 20;
export const WIND_K = 0.01;
export const LEE_MAX = 1.5;
export const WINDWARD_MIN = 0.5;
export const SECTOR = 60;
export const DDF = 0.06;
export const SUN_K = 0.8;
export const COMPACT = 0.0015;

export const STATUS_OK = 40;
export const STATUS_WATCH = 20;

export type Status = "ok" | "watch" | "critical";
export type Confidence = "high" | "medium" | "low";
export type Difficulty = "green" | "blue" | "red" | "black";

export interface WeatherHour {
  t: string;
  temperatureC: number;
  snowfallCm: number;
  windSpeedKmh: number;
  windDirDeg: number;
  sunshine: number;
}

export interface Source {
  id: string;
  name: string;
  weight: number;
}

export interface Segment {
  id: string;
  pisteId: string;
  name: string;
  altitudeTop: number;
  altitudeBottom: number;
  slopeDeg: number;
  aspectDeg: number;
  initialDepthCm: number;
  geometry: { type: "LineString"; coordinates: [number, number][] };
}

export interface Piste {
  id: string;
  name: string;
  difficulty: Difficulty;
  segmentIds: string[];
}

/** Détail d'une heure de simulation pour un tronçon. */
export interface SimHour {
  /** Hauteur après l'heure. */
  depth: number;
  /** Neige ajoutée (après altitude, pluie et vent). */
  snow: number;
  /** Fonte potentielle (formule DDF). */
  melt: number;
  /** Fonte réellement retirée (bornée par le manteau disponible). */
  meltEff: number;
  /** Perte par tassement. */
  compact: number;
  /** Effet du vent sur la neige de l'heure (neige − neige sans vent). */
  windDelta: number;
  /** Précipitation tombée en pluie. */
  rain: boolean;
  /** Température au tronçon. */
  tz: number;
}

export const round1 = (x: number): number => {
  const r = Math.round(x * 10) / 10;
  return r === 0 ? 0 : r;
};

/** Écart angulaire le plus court, 0–180°. */
export function angularDiff(a: number, b: number): number {
  const d = (((a - b) % 360) + 360) % 360;
  return Math.min(d, 360 - d);
}

export function midAltitude(s: Pick<Segment, "altitudeTop" | "altitudeBottom">): number {
  return (s.altitudeTop + s.altitudeBottom) / 2;
}

/** Ensoleillement relatif du versant : 0 au nord, 1 au sud. */
export function solarExposure(aspectDeg: number): number {
  return (1 - Math.cos((aspectDeg * Math.PI) / 180)) / 2;
}

/** Fusion des sources heure par heure (moyenne pondérée ; vent = source de plus gros poids). */
export function fuseSources(
  sources: Source[],
  series: Record<string, WeatherHour[]>,
): WeatherHour[] {
  const totalW = sources.reduce((a, s) => a + s.weight, 0) || 1;
  const main = [...sources].sort((a, b) => b.weight - a.weight)[0];
  const n = series[main.id].length;
  const out: WeatherHour[] = [];
  for (let i = 0; i < n; i++) {
    let temperatureC = 0;
    let snowfallCm = 0;
    let windSpeedKmh = 0;
    let sunshine = 0;
    for (const s of sources) {
      const h = series[s.id][i];
      const w = s.weight / totalW;
      temperatureC += w * h.temperatureC;
      snowfallCm += w * h.snowfallCm;
      windSpeedKmh += w * h.windSpeedKmh;
      sunshine += w * h.sunshine;
    }
    out.push({
      t: series[main.id][i].t,
      temperatureC,
      snowfallCm,
      windSpeedKmh,
      windDirDeg: series[main.id][i].windDirDeg,
      sunshine,
    });
  }
  return out;
}

/** Simule un tronçon heure par heure. Renvoie une entrée par heure de météo. */
export function simulateSegment(
  seg: Pick<Segment, "altitudeTop" | "altitudeBottom" | "aspectDeg" | "initialDepthCm">,
  weather: WeatherHour[],
): SimHour[] {
  const dz = midAltitude(seg) - Z_REF;
  const sunRel = solarExposure(seg.aspectDeg);
  let depth = seg.initialDepthCm;
  const out: SimHour[] = [];
  for (const w of weather) {
    const tz = w.temperatureC - LAPSE * dz;
    const rain = tz > RAIN_T;
    const base = rain ? 0 : Math.max(0, w.snowfallCm * (1 + OROG * dz));
    let snow = base;
    if (w.windSpeedKmh >= WIND_MIN) {
      const excess = w.windSpeedKmh - WIND_MIN;
      const lee = (w.windDirDeg + 180) % 360;
      if (angularDiff(seg.aspectDeg, lee) <= SECTOR) {
        snow = base * Math.min(LEE_MAX, 1 + WIND_K * excess);
      } else if (angularDiff(seg.aspectDeg, w.windDirDeg) <= SECTOR) {
        snow = base * Math.max(WINDWARD_MIN, 1 - WIND_K * excess);
      }
    }
    const melt = tz > 0 ? DDF * tz * (1 + SUN_K * w.sunshine * sunRel) : 0;
    const beforeCompact = Math.max(0, depth + snow - melt);
    const next = beforeCompact * (1 - COMPACT);
    out.push({
      depth: next,
      snow,
      melt,
      meltEff: depth + snow - beforeCompact,
      compact: beforeCompact - next,
      windDelta: snow - base,
      rain: rain && w.snowfallCm > 0,
      tz,
    });
    depth = next;
  }
  return out;
}

/** Hauteur à l'instant n (n heures écoulées depuis start). */
export function depthAt(initial: number, sim: SimHour[], n: number): number {
  return n <= 0 ? initial : sim[n - 1].depth;
}

/** Neige fraîche sur les 24 h précédant l'instant n. */
export function fresh24At(sim: SimHour[], n: number): number {
  let s = 0;
  for (let i = Math.max(0, n - 24); i < n; i++) s += sim[i].snow;
  return s;
}

export function statusOf(depthMinCm: number): Status {
  if (depthMinCm >= STATUS_OK) return "ok";
  if (depthMinCm >= STATUS_WATCH) return "watch";
  return "critical";
}

export function confidenceOf(spreadCm: number): Confidence {
  if (spreadCm <= 5) return "high";
  if (spreadCm <= 15) return "medium";
  return "low";
}

/** Totaux bruts de chute par source sur les heures [from, to). */
export function sourcesWindow(
  sources: Source[],
  series: Record<string, WeatherHour[]>,
  fromIdx: number,
  toIdx: number,
) {
  const totals = sources.map((s) => {
    let sum = 0;
    for (let i = Math.max(0, fromIdx); i < Math.min(toIdx, series[s.id].length); i++) {
      sum += series[s.id][i].snowfallCm;
    }
    return { id: s.id, snowfallTotalCm: sum };
  });
  const vals = totals.map((t) => t.snowfallTotalCm);
  const spread = vals.length ? Math.max(...vals) - Math.min(...vals) : 0;
  const spreadCm = round1(spread);
  return {
    sources: totals.map((t) => ({ id: t.id, snowfallTotalCm: round1(t.snowfallTotalCm) })),
    spreadCm,
    confidence: confidenceOf(spreadCm),
  };
}
