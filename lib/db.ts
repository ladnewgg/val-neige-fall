// Chargement des données figées (data/*.json) dans une base SQLite en mémoire.
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import type { Difficulty, Piste, Segment, Source, WeatherHour } from "./model";

interface StationFile {
  id: string;
  name: string;
  center: [number, number];
  start: string;
  hours: number;
  sources: Source[];
  pistes: Piste[];
  segments: Segment[];
}

interface WeatherFile {
  start: string;
  hours: number;
  referenceAltitude: number;
  sources: Record<string, WeatherHour[]>;
}

const SCHEMA = `
CREATE TABLE station (id TEXT PRIMARY KEY, name TEXT, lon REAL, lat REAL, start TEXT, hours INTEGER);
CREATE TABLE source (id TEXT PRIMARY KEY, name TEXT, weight REAL, ord INTEGER);
CREATE TABLE piste (id TEXT PRIMARY KEY, name TEXT, difficulty TEXT, ord INTEGER);
CREATE TABLE segment (
  id TEXT PRIMARY KEY, piste_id TEXT REFERENCES piste(id), ord INTEGER, name TEXT,
  altitude_top REAL, altitude_bottom REAL, slope_deg REAL, aspect_deg REAL,
  initial_depth_cm REAL, geometry TEXT
);
CREATE TABLE weather (
  source_id TEXT REFERENCES source(id), hour INTEGER, t TEXT,
  temperature_c REAL, snowfall_cm REAL, wind_speed_kmh REAL, wind_dir_deg REAL, sunshine REAL,
  PRIMARY KEY (source_id, hour)
);
`;

function load(): Database.Database {
  const dir = path.join(process.cwd(), "data");
  const station = JSON.parse(fs.readFileSync(path.join(dir, "station.json"), "utf8")) as StationFile;
  const weather = JSON.parse(fs.readFileSync(path.join(dir, "weather.json"), "utf8")) as WeatherFile;

  const db = new Database(":memory:");
  db.exec(SCHEMA);
  db.transaction(() => {
    db.prepare("INSERT INTO station VALUES (?, ?, ?, ?, ?, ?)").run(
      station.id, station.name, station.center[0], station.center[1], station.start, station.hours,
    );
    const insSource = db.prepare("INSERT INTO source VALUES (?, ?, ?, ?)");
    station.sources.forEach((s, i) => insSource.run(s.id, s.name, s.weight, i));
    const insPiste = db.prepare("INSERT INTO piste VALUES (?, ?, ?, ?)");
    station.pistes.forEach((p, i) => insPiste.run(p.id, p.name, p.difficulty, i));
    const insSeg = db.prepare("INSERT INTO segment VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
    const byId = new Map(station.segments.map((s) => [s.id, s]));
    for (const p of station.pistes) {
      p.segmentIds.forEach((sid, i) => {
        const s = byId.get(sid);
        if (!s) return;
        insSeg.run(
          s.id, p.id, i, s.name, s.altitudeTop, s.altitudeBottom, s.slopeDeg, s.aspectDeg,
          s.initialDepthCm, JSON.stringify(s.geometry),
        );
      });
    }
    const insW = db.prepare("INSERT INTO weather VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    for (const [sid, rows] of Object.entries(weather.sources)) {
      rows.forEach((r, i) =>
        insW.run(sid, i, r.t, r.temperatureC, r.snowfallCm, r.windSpeedKmh, r.windDirDeg, r.sunshine),
      );
    }
  })();
  return db;
}

const g = globalThis as unknown as { __valNeigeDb?: Database.Database };

export function getDb(): Database.Database {
  if (!g.__valNeigeDb) g.__valNeigeDb = load();
  return g.__valNeigeDb;
}

export interface StationData {
  id: string;
  name: string;
  center: [number, number];
  start: string;
  hours: number;
  sources: Source[];
  pistes: Piste[];
  segments: Segment[];
  weather: Record<string, WeatherHour[]>;
}

/** Relit l'ensemble de la station depuis la base. */
export function readStation(): StationData {
  const db = getDb();
  const st = db.prepare("SELECT * FROM station").get() as {
    id: string; name: string; lon: number; lat: number; start: string; hours: number;
  };
  const sources = db.prepare("SELECT id, name, weight FROM source ORDER BY ord").all() as Source[];
  const segRows = db.prepare("SELECT * FROM segment ORDER BY piste_id, ord").all() as {
    id: string; piste_id: string; ord: number; name: string; altitude_top: number;
    altitude_bottom: number; slope_deg: number; aspect_deg: number; initial_depth_cm: number;
    geometry: string;
  }[];
  const segments: Segment[] = segRows.map((r) => ({
    id: r.id,
    pisteId: r.piste_id,
    name: r.name,
    altitudeTop: r.altitude_top,
    altitudeBottom: r.altitude_bottom,
    slopeDeg: r.slope_deg,
    aspectDeg: r.aspect_deg,
    initialDepthCm: r.initial_depth_cm,
    geometry: JSON.parse(r.geometry),
  }));
  const pisteRows = db.prepare("SELECT id, name, difficulty FROM piste ORDER BY ord").all() as {
    id: string; name: string; difficulty: Difficulty;
  }[];
  const pistes: Piste[] = pisteRows.map((p) => ({
    ...p,
    segmentIds: segRows.filter((s) => s.piste_id === p.id).sort((a, b) => a.ord - b.ord).map((s) => s.id),
  }));
  const weather: Record<string, WeatherHour[]> = {};
  const wq = db.prepare(
    `SELECT t, temperature_c AS temperatureC, snowfall_cm AS snowfallCm, wind_speed_kmh AS windSpeedKmh,
            wind_dir_deg AS windDirDeg, sunshine FROM weather WHERE source_id = ? ORDER BY hour`,
  );
  for (const s of sources) weather[s.id] = wq.all(s.id) as WeatherHour[];
  return {
    id: st.id, name: st.name, center: [st.lon, st.lat], start: st.start, hours: st.hours,
    sources, pistes, segments, weather,
  };
}
