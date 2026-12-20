"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ExpressionSpecification, Map as MLMap, StyleSpecification } from "maplibre-gl";
import type { AppData } from "./ValNeigeApp";
import type { Status } from "@/lib/model";
import { STATUS_COLOR, localHour, hourMs } from "@/lib/format";
import { DifficultyMark } from "./PisteList";
import SnowOverlay from "./SnowOverlay";

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const TERRARIUM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const STATUS_INDEX: Record<Status, number> = { ok: 0, watch: 1, critical: 2 };

const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "bg", type: "background", paint: { "background-color": "#f1f5f9" } }],
};

async function loadStyle(): Promise<StyleSpecification> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(STYLE_URL, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as StyleSpecification;
  } catch {
    return FALLBACK_STYLE;
  }
}

/** "none" sans WebGL, "soft" pour un rendu logiciel (pas de relief 3D), sinon "full". */
function webglLevel(): "none" | "soft" | "full" {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return "none";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /swiftshader|llvmpipe|software/i.test(renderer) ? "soft" : "full";
  } catch {
    return "none";
  }
}

type Bounds = [[number, number], [number, number]];

function boundsOf(coords: [number, number][]): Bounds {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of coords) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return [[minX, minY], [maxX, maxY]];
}

interface Props {
  data: AppData;
  n: number;
  statuses: Record<string, Status>;
  selected: string | null;
  hovered: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}

export default function MapView(props: Props) {
  const { data, n, statuses, selected, hovered } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState(true);
  const [labelEls, setLabelEls] = useState<Record<string, HTMLElement>>({});
  const cb = useRef(props);
  useEffect(() => {
    cb.current = props;
  });

  const geo = useMemo(() => {
    const byPiste: Record<string, [number, number][]> = {};
    const anchor: Record<string, [number, number]> = {};
    for (const p of data.pistes) {
      const coords = p.segmentIds.flatMap(
        (sid) => data.geojson.features.find((f) => f.properties.segmentId === sid)!.geometry.coordinates as [number, number][],
      );
      byPiste[p.id] = coords;
      anchor[p.id] = coords[Math.floor(coords.length / 2)];
    }
    const all = Object.values(byPiste).flat();
    return { byPiste, anchor, all: boundsOf(all) };
  }, [data]);

  // Création de la carte (une seule fois).
  useEffect(() => {
    let cancelled = false;
    let map: MLMap | null = null;
    (async () => {
      const level = webglLevel();
      if (level === "none") {
        setFailed(true);
        return;
      }
      const full = level === "full";
      const [{ default: maplibregl }, style] = await Promise.all([import("maplibre-gl"), loadStyle()]);
      if (cancelled || !containerRef.current) return;
      try {
        map = new maplibregl.Map({
          container: containerRef.current,
          style,
          bounds: geo.all,
          fitBoundsOptions: { padding: 60 },
          pitch: full ? 55 : 0,
          bearing: full ? -20 : 0,
          maxPitch: 78,
          attributionControl: false,
          cooperativeGestures: false,
        });
      } catch {
        setFailed(true);
        return;
      }
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
      map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

      map.on("load", () => {
        if (!map) return;
        const firstSymbol = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
        const dem = { type: "raster-dem" as const, tiles: [TERRARIUM], tileSize: 256, encoding: "terrarium" as const, maxzoom: 14 };
        map.addSource("dem", dem);
        map.addSource("dem-shade", dem);
        map.addLayer(
          {
            id: "hillshade",
            type: "hillshade",
            source: "dem-shade",
            paint: {
              "hillshade-exaggeration": 0.6,
              "hillshade-shadow-color": "#475569",
              "hillshade-highlight-color": "#ffffff",
              "hillshade-accent-color": "#64748b",
            },
          },
          firstSymbol,
        );
        if (full) map.setTerrain({ source: "dem", exaggeration: 1.4 });
        if (full) try {
          map.setSky({
            "sky-color": "#bcd7f0",
            "horizon-color": "#eef3f8",
            "fog-color": "#eef3f8",
            "sky-horizon-blend": 0.6,
            "horizon-fog-blend": 0.7,
            "fog-ground-blend": 0.85,
          });
        } catch {
          /* ciel optionnel */
        }

        map.addSource("pistes", { type: "geojson", data: data.geojson, promoteId: "segmentId" });
        const fs = (k: string) => ["coalesce", ["feature-state", k], 0] as ExpressionSpecification;
        const width: ExpressionSpecification = [
          "+",
          ["interpolate", ["linear"], fs("depth"), 0, 2.5, 150, 10],
          ["*", 2.5, ["max", fs("hov"), fs("sel")]],
        ];
        const color: ExpressionSpecification = [
          "match", fs("status"),
          0, STATUS_COLOR.ok,
          1, STATUS_COLOR.watch,
          2, STATUS_COLOR.critical,
          "#94a3b8",
        ];
        const opacity: ExpressionSpecification = ["case", ["==", fs("dim"), 1], 0.3, 1];
        map.addLayer({
          id: "piste-glow",
          type: "line",
          source: "pistes",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": color,
            "line-width": ["+", width, 14],
            "line-blur": 10,
            "line-opacity": ["case", ["==", fs("dim"), 1], 0, ["+", 0.25, ["*", 0.35, ["max", fs("hov"), fs("sel")]]]],
          },
        });
        map.addLayer({
          id: "piste-casing",
          type: "line",
          source: "pistes",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#ffffff", "line-width": ["+", width, 4], "line-opacity": opacity },
        });
        map.addLayer({
          id: "piste-line",
          type: "line",
          source: "pistes",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": color, "line-width": width, "line-opacity": opacity },
        });
        map.addLayer({
          id: "piste-hit",
          type: "line",
          source: "pistes",
          paint: { "line-color": "#000", "line-width": 22, "line-opacity": 0 },
        });

        const pisteOf = (e: { features?: { properties: Record<string, unknown> }[] }) =>
          (e.features?.[0]?.properties.pisteId as string | undefined) ?? null;
        map.on("mousemove", "piste-hit", (e) => {
          map!.getCanvas().style.cursor = "pointer";
          cb.current.onHover(pisteOf(e));
        });
        map.on("mouseleave", "piste-hit", () => {
          map!.getCanvas().style.cursor = "";
          cb.current.onHover(null);
        });
        map.on("click", "piste-hit", (e) => {
          const id = pisteOf(e);
          if (id) cb.current.onSelect(id);
        });

        // Étiquettes HTML (contenu rendu par React via des portails).
        const els: Record<string, HTMLElement> = {};
        for (const p of data.pistes) {
          const el = document.createElement("div");
          el.setAttribute("aria-hidden", "true");
          new maplibregl.Marker({ element: el, anchor: "bottom", offset: [0, -6] }).setLngLat(geo.anchor[p.id]).addTo(map);
          els[p.id] = el;
        }
        containerRef.current?.querySelector(".maplibregl-compact-show")?.classList.remove("maplibregl-compact-show");
        setLabelEls(els);
        setFull(full);
        setReady(true);
      });
    })();
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
  }, [data, geo]);

  // Mise à jour des états (hauteur, couleur, sélection) à chaque instant.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    for (const s of data.segments) {
      map.setFeatureState(
        { source: "pistes", id: s.id },
        {
          depth: s.depth[n],
          status: STATUS_INDEX[statuses[s.pisteId]],
          sel: selected === s.pisteId ? 1 : 0,
          hov: hovered === s.pisteId ? 1 : 0,
          dim: selected && selected !== s.pisteId ? 1 : 0,
        },
      );
    }
  }, [ready, data.segments, n, statuses, selected, hovered]);

  // Cadrage sur la piste sélectionnée.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const desktop = window.matchMedia("(min-width: 1024px)").matches;
    const b = selected ? boundsOf(geo.byPiste[selected]) : geo.all;
    map.fitBounds(b, {
      padding: selected
        ? desktop
          ? { top: 90, bottom: 200, left: 120, right: 560 }
          : { top: 60, bottom: 40, left: 40, right: 40 }
        : desktop
          ? { top: 80, bottom: 190, left: 80, right: 80 }
          : { top: 90, bottom: 60, left: 30, right: 60 },
      pitch: full ? (selected ? 60 : 55) : 0,
      bearing: map.getBearing(),
      maxZoom: 14.6,
      duration: full ? 1400 : 0,
      essential: false,
    });
  }, [ready, selected, geo, full]);

  const w = data.weather[Math.max(0, n - 1)];
  const night = (() => {
    const h = localHour(hourMs(data.startMs, n));
    return h < 8 || h >= 17;
  })();

  return (
    <div role="region" aria-label="Carte" className="absolute inset-0 overflow-hidden bg-gradient-to-b from-sky-100 to-slate-100">
      {!failed && <div ref={containerRef} className="h-full w-full" />}
      {failed && <SchematicMap {...props} geo={geo} />}
      {!ready && !failed && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <p className="animate-pulse rounded-full bg-white/80 px-4 py-2 text-sm text-slate-500 shadow-sm">Chargement du relief…</p>
        </div>
      )}
      <div
        className="pointer-events-none absolute inset-0 bg-indigo-950 mix-blend-multiply transition-opacity duration-700"
        style={{ opacity: night ? 0.14 : 0 }}
        aria-hidden
      />
      <SnowOverlay intensity={w.temperatureC <= 1 ? w.snowfallCm : 0} windKmh={w.windSpeedKmh} windDirDeg={w.windDirDeg} />
      {Object.entries(labelEls).map(([id, el]) => {
        const p = data.pistes.find((x) => x.id === id)!;
        const st = statuses[id];
        const dim = selected !== null && selected !== id;
        return createPortal(
          <div
            onClick={() => cb.current.onSelect(id)}
            onMouseEnter={() => cb.current.onHover(id)}
            onMouseLeave={() => cb.current.onHover(null)}
            className={`flex cursor-pointer items-center gap-1.5 rounded-full bg-white/95 py-1 pr-1 pl-2 text-[12px] font-medium whitespace-nowrap text-slate-800 shadow-md ring-1 transition-all duration-300 ${
              hovered === id || selected === id ? "scale-110 ring-slate-900/30" : "ring-slate-900/10"
            } ${dim ? "opacity-40" : ""}`}
          >
            <DifficultyMark d={p.difficulty} size={10} />
            {p.name}
            <span className="tabular rounded-full px-1.5 py-0.5 text-[11px] font-semibold text-white transition-colors duration-500" style={{ background: STATUS_COLOR[st] }}>
              {Math.round(p.depthMin[n])}
            </span>
          </div>,
          el,
          id,
        );
      })}
    </div>
  );
}

/** Repli sans WebGL : plan schématique en SVG. */
function SchematicMap({
  data,
  n,
  statuses,
  selected,
  hovered,
  onHover,
  onSelect,
  geo,
}: Props & { geo: { all: Bounds; anchor: Record<string, [number, number]> } }) {
  const [[x0, y0], [x1, y1]] = geo.all;
  const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
  const W = 1000;
  const pad = 60;
  const sx = (W - 2 * pad) / ((x1 - x0) * k);
  const Hh = (y1 - y0) * sx + 2 * pad;
  const P = ([x, y]: [number, number]) => [pad + (x - x0) * k * sx, Hh - pad - (y - y0) * sx];
  return (
    <svg viewBox={`0 0 ${W} ${Hh}`} className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet">
      {data.geojson.features.map((f) => {
        const pid = f.properties.pisteId;
        const seg = data.segments.find((s) => s.id === f.properties.segmentId)!;
        const d = f.geometry.coordinates.map((c, i) => `${i ? "L" : "M"}${P(c as [number, number]).join(",")}`).join("");
        const w = 3 + (Math.min(150, seg.depth[n]) / 150) * 8 + (hovered === pid || selected === pid ? 3 : 0);
        return (
          <g key={f.properties.segmentId} opacity={selected && selected !== pid ? 0.3 : 1} className="cursor-pointer" onClick={() => onSelect(pid)} onMouseEnter={() => onHover(pid)} onMouseLeave={() => onHover(null)}>
            <path d={d} stroke="#fff" strokeWidth={w + 4} fill="none" strokeLinecap="round" />
            <path d={d} stroke={STATUS_COLOR[statuses[pid]]} strokeWidth={w} fill="none" strokeLinecap="round" />
          </g>
        );
      })}
      {data.pistes.map((p) => {
        const [x, y] = P(geo.anchor[p.id]);
        return (
          <text key={p.id} x={x + 12} y={y} className="fill-slate-700 text-[18px] font-medium" aria-hidden>
            {p.name}
          </text>
        );
      })}
    </svg>
  );
}
