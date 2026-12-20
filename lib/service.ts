// Calculs servis par l'API et la page. Tout est calculé une fois puis mis en cache.
import { readStation, type StationData } from "./db";
import {
  depthAt,
  fresh24At,
  fuseSources,
  midAltitude,
  round1,
  simulateSegment,
  sourcesWindow,
  statusOf,
  type Confidence,
  type Difficulty,
  type SimHour,
  type Status,
  type WeatherHour,
} from "./model";

const HOUR = 3_600_000;

interface Computed {
  station: StationData;
  startMs: number;
  fused: WeatherHour[];
  sim: Map<string, SimHour[]>;
  simBySource: Map<string, Record<string, SimHour[]>>;
}

const g = globalThis as unknown as { __valNeigeComputed?: Computed };

function compute(): Computed {
  if (g.__valNeigeComputed) return g.__valNeigeComputed;
  const station = readStation();
  const fused = fuseSources(station.sources, station.weather);
  const sim = new Map<string, SimHour[]>();
  const simBySource = new Map<string, Record<string, SimHour[]>>();
  for (const seg of station.segments) {
    sim.set(seg.id, simulateSegment(seg, fused));
    const by: Record<string, SimHour[]> = {};
    for (const src of station.sources) by[src.id] = simulateSegment(seg, station.weather[src.id]);
    simBySource.set(seg.id, by);
  }
  g.__valNeigeComputed = { station, startMs: Date.parse(station.start), fused, sim, simBySource };
  return g.__valNeigeComputed;
}

export class BadRequest extends Error {}

export function stationInfo() {
  const { station, startMs } = compute();
  return {
    id: station.id,
    name: station.name,
    center: station.center,
    start: station.start,
    end: new Date(startMs + station.hours * HOUR).toISOString().replace(".000Z", "Z"),
    sources: station.sources.map((s) => ({ id: s.id, name: s.name, weight: s.weight })),
  };
}

function parseInstant(value: string | null, label: string): number {
  if (value === null || value.trim() === "") throw new BadRequest(`Paramètre « ${label} » vide`);
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new BadRequest(`Paramètre « ${label} » invalide : ${value}`);
  return ms;
}

/** Convertit `at` en nombre d'heures écoulées (0–hours). Défaut : fin de période. */
export function hourIndex(at: string | null): number {
  const { station, startMs } = compute();
  if (at === null) return station.hours;
  const ms = parseInstant(at, "at");
  const n = Math.floor((ms - startMs) / HOUR);
  if (ms < startMs || n > station.hours) {
    throw new BadRequest(`« at » hors de la période (${station.hours} h depuis ${station.start})`);
  }
  return n;
}

export interface PisteSummary {
  id: string;
  name: string;
  difficulty: Difficulty;
  depthMinCm: number;
  depthAvgCm: number;
  fresh24hCm: number;
  status: Status;
}

function segmentState(segId: string, n: number) {
  const { station, sim } = compute();
  const seg = station.segments.find((s) => s.id === segId)!;
  const s = sim.get(segId)!;
  return { seg, depth: depthAt(seg.initialDepthCm, s, n), fresh: fresh24At(s, n) };
}

function pisteAt(pisteId: string, n: number) {
  const { station } = compute();
  const p = station.pistes.find((x) => x.id === pisteId);
  if (!p) return null;
  const segs = p.segmentIds.map((id) => segmentState(id, n));
  const depths = segs.map((s) => s.depth);
  const depthMinCm = round1(Math.min(...depths));
  const summary: PisteSummary = {
    id: p.id,
    name: p.name,
    difficulty: p.difficulty,
    depthMinCm,
    depthAvgCm: round1(depths.reduce((a, b) => a + b, 0) / depths.length),
    fresh24hCm: round1(segs.reduce((a, s) => a + s.fresh, 0) / segs.length),
    status: statusOf(depthMinCm),
  };
  return { summary, segs };
}

export function listPistes(n: number): PisteSummary[] {
  return compute().station.pistes.map((p) => pisteAt(p.id, n)!.summary);
}

export function pisteDetail(id: string, n: number) {
  const r = pisteAt(id, n);
  if (!r) return null;
  return {
    ...r.summary,
    segments: r.segs.map(({ seg, depth, fresh }) => ({
      id: seg.id,
      name: seg.name,
      altitudeMid: round1(midAltitude(seg)),
      aspectDeg: seg.aspectDeg,
      depthCm: round1(depth),
      fresh24hCm: round1(fresh),
    })),
  };
}

export function segmentSeries(id: string) {
  const { station, sim, simBySource } = compute();
  const s = sim.get(id);
  if (!s) return null;
  const by = simBySource.get(id)!;
  return {
    segmentId: id,
    hours: s.map((h, i) => ({
      t: station.weather[station.sources[0].id][i].t,
      depthCm: round1(h.depth),
      snowfallCm: round1(h.snow),
      meltCm: round1(h.melt),
      bySource: Object.fromEntries(station.sources.map((src) => [src.id, round1(by[src.id][i].depth)])),
    })),
  };
}

export function sourcesSummary(from: string | null, to: string | null) {
  const { station, startMs } = compute();
  const fromMs = from === null ? startMs : parseInstant(from, "from");
  const toMs = to === null ? startMs + station.hours * HOUR : parseInstant(to, "to");
  if (fromMs > toMs) throw new BadRequest("« from » doit précéder « to »");
  // Heure i incluse si son horodatage t_i ∈ [from, to).
  const fromIdx = Math.ceil((fromMs - startMs) / HOUR);
  const toIdx = Math.ceil((toMs - startMs) / HOUR);
  return sourcesWindow(station.sources, station.weather, fromIdx, toIdx);
}

// ---------------------------------------------------------------------------
// Charge utile complète pour l'interface : toute la semaine, heure par heure,
// avec les mêmes arrondis que l'API (les valeurs affichées sont identiques).

export interface TimelineSegment {
  id: string;
  pisteId: string;
  name: string;
  altitudeTop: number;
  altitudeBottom: number;
  altitudeMid: number;
  slopeDeg: number;
  aspectDeg: number;
  initialDepthCm: number;
  /** n = 0..hours */
  depth: number[];
  fresh24h: number[];
  bySource: Record<string, number[]>;
  /** i = 0..hours-1 */
  snow: number[];
  meltEff: number[];
  compact: number[];
  windDelta: number[];
  rain: number[];
  tz: number[];
}

export interface TimelinePiste {
  id: string;
  name: string;
  difficulty: Difficulty;
  segmentIds: string[];
  depthMin: number[];
  depthAvg: number[];
  fresh24h: number[];
}

export interface TimelineConfidence {
  level: Confidence;
  spreadCm: number;
  totals: Record<string, number>;
}

export interface Timeline {
  station: ReturnType<typeof stationInfo> & { hours: number };
  pistes: TimelinePiste[];
  segments: TimelineSegment[];
  weather: Omit<WeatherHour, "t">[];
  sourceSnow: Record<string, number[]>;
  confidence: TimelineConfidence[];
  geojson: GeoJSON.FeatureCollection<GeoJSON.LineString, { segmentId: string; pisteId: string }>;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export function timeline(): Timeline {
  const { station, fused, sim, simBySource } = compute();
  const H = station.hours;
  const range = Array.from({ length: H + 1 }, (_, n) => n);

  const segments: TimelineSegment[] = station.segments.map((seg) => {
    const s = sim.get(seg.id)!;
    const by = simBySource.get(seg.id)!;
    return {
      id: seg.id,
      pisteId: seg.pisteId,
      name: seg.name,
      altitudeTop: seg.altitudeTop,
      altitudeBottom: seg.altitudeBottom,
      altitudeMid: midAltitude(seg),
      slopeDeg: seg.slopeDeg,
      aspectDeg: seg.aspectDeg,
      initialDepthCm: seg.initialDepthCm,
      depth: range.map((n) => round1(depthAt(seg.initialDepthCm, s, n))),
      fresh24h: range.map((n) => round1(fresh24At(s, n))),
      bySource: Object.fromEntries(
        station.sources.map((src) => [
          src.id,
          range.map((n) => round1(depthAt(seg.initialDepthCm, by[src.id], n))),
        ]),
      ),
      snow: s.map((h) => r2(h.snow)),
      meltEff: s.map((h) => r2(h.meltEff)),
      compact: s.map((h) => r2(h.compact)),
      windDelta: s.map((h) => r2(h.windDelta)),
      rain: s.map((h) => (h.rain ? 1 : 0)),
      tz: s.map((h) => round1(h.tz)),
    };
  });

  const pistes: TimelinePiste[] = station.pistes.map((p) => {
    const rows = range.map((n) => pisteAt(p.id, n)!.summary);
    return {
      id: p.id,
      name: p.name,
      difficulty: p.difficulty,
      segmentIds: p.segmentIds,
      depthMin: rows.map((r) => r.depthMinCm),
      depthAvg: rows.map((r) => r.depthAvgCm),
      fresh24h: rows.map((r) => r.fresh24hCm),
    };
  });

  const confidence = range.map((n) => {
    const w = sourcesWindow(station.sources, station.weather, n - 24, n);
    return {
      level: w.confidence,
      spreadCm: w.spreadCm,
      totals: Object.fromEntries(w.sources.map((s) => [s.id, s.snowfallTotalCm])),
    };
  });

  return {
    station: { ...stationInfo(), hours: H },
    pistes,
    segments,
    weather: fused.map((w) => ({
      temperatureC: round1(w.temperatureC),
      snowfallCm: r2(w.snowfallCm),
      windSpeedKmh: round1(w.windSpeedKmh),
      windDirDeg: w.windDirDeg,
      sunshine: r2(w.sunshine),
    })),
    sourceSnow: Object.fromEntries(
      station.sources.map((s) => [s.id, station.weather[s.id].map((h) => h.snowfallCm)]),
    ),
    confidence,
    geojson: {
      type: "FeatureCollection",
      features: station.segments.map((seg) => ({
        type: "Feature",
        id: station.segments.indexOf(seg),
        properties: { segmentId: seg.id, pisteId: seg.pisteId },
        geometry: { type: "LineString", coordinates: seg.geometry.coordinates },
      })),
    },
  };
}
