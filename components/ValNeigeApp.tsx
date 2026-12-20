"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { Timeline } from "@/lib/service";
import { statusOf, type Status } from "@/lib/model";
import { SOURCE_COLORS, STATUS_COLOR } from "@/lib/format";
import MapView from "./MapView";
import TimeBar from "./TimeBar";
import PisteList from "./PisteList";
import PisteDialog from "./PisteDialog";
import ConfidenceCard from "./ConfidenceCard";
import Legend from "./Legend";
import NowCard from "./NowCard";

export interface AppData extends Timeline {
  startMs: number;
  sourceColor: Record<string, string>;
}

const HOURS_PER_SECOND = 8;

export default function ValNeigeApp({ data: raw }: { data: Timeline }) {
  const data: AppData = useMemo(
    () => ({
      ...raw,
      startMs: Date.parse(raw.station.start),
      sourceColor: Object.fromEntries(raw.station.sources.map((s, i) => [s.id, SOURCE_COLORS[i % SOURCE_COLORS.length]])),
    }),
    [raw],
  );
  const H = data.station.hours;

  const [n, setN] = useState(H);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const lastTrigger = useRef<HTMLElement | null>(null);

  // Lecture animée de la semaine.
  const nRef = useRef(n);
  useEffect(() => {
    nRef.current = n;
  }, [n]);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      if (nRef.current >= H) setPlaying(false);
      else setN(nRef.current + 1);
    }, 1000 / (HOURS_PER_SECOND * speed));
    return () => window.clearInterval(id);
  }, [playing, speed, H]);

  const togglePlay = useCallback(() => {
    if (!playing && nRef.current >= H) setN(0);
    setPlaying(!playing);
  }, [playing, H]);

  const scrub = useCallback((v: number) => {
    setPlaying(false);
    setN(Math.max(0, Math.min(H, Math.round(v))));
  }, [H]);

  // Raccourcis clavier globaux (hors champs de saisie).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, button, [role=dialog], .maplibregl-canvas")) return;
      if (e.key === " ") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const step = (e.shiftKey ? 24 : 1) * (e.key === "ArrowRight" ? 1 : -1);
        scrub(nRef.current + step);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay, scrub]);

  const statuses = useMemo(() => {
    const m: Record<string, Status> = {};
    for (const p of data.pistes) m[p.id] = statusOf(p.depthMin[n]);
    return m;
  }, [data.pistes, n]);

  const open = useCallback((id: string) => {
    lastTrigger.current = document.activeElement as HTMLElement | null;
    setSelected(id);
  }, []);

  const close = useCallback(() => {
    setSelected(null);
    const el = lastTrigger.current;
    if (el && document.contains(el)) el.focus();
  }, []);

  const counts = { ok: 0, watch: 0, critical: 0 } as Record<Status, number>;
  for (const p of data.pistes) counts[statuses[p.id]]++;
  const selectedPiste = data.pistes.find((p) => p.id === selected) ?? null;

  return (
    <div className="flex min-h-dvh flex-col pb-36 lg:grid lg:h-dvh lg:grid-cols-[400px_1fr] lg:pb-0">
      {/* Colonne latérale */}
      <aside className="order-2 flex min-h-0 flex-col lg:order-1 lg:border-r lg:border-slate-200/80 lg:bg-white/70 lg:backdrop-blur">
        <header className="hidden items-center gap-3 px-6 pt-6 pb-4 lg:flex">
          <Logo />
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">{data.station.name}</h1>
            <p className="text-[13px] text-slate-500">Enneigement estimé par tronçon · {data.station.sources.length} sources météo</p>
          </div>
        </header>

        <div className="flex flex-col gap-3 px-4 pt-4 lg:px-6 lg:pt-0">
          <StationSummary counts={counts} total={data.pistes.length} />
          <ConfidenceCard data={data} n={n} />
        </div>

        <div className="min-h-0 flex-1 px-4 pt-5 pb-6 lg:overflow-y-auto lg:px-6">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-slate-500">Pistes</h2>
            <span className="text-xs text-slate-400">hauteur minimale</span>
          </div>
          <PisteList
            data={data}
            n={n}
            statuses={statuses}
            selected={selected}
            hovered={hovered}
            onHover={setHovered}
            onSelect={open}
          />
          <Method />
        </div>
      </aside>

      {/* Carte */}
      <main className="relative order-1 h-[58dvh] min-h-[360px] lg:order-2 lg:h-auto">
        <header className="absolute top-3 left-3 z-20 flex items-center gap-2.5 rounded-2xl bg-white/85 py-2 pr-4 pl-2.5 shadow-sm ring-1 ring-slate-900/5 backdrop-blur lg:hidden">
          <Logo small />
          <div className="leading-tight">
            <h1 className="text-base font-semibold tracking-tight">{data.station.name}</h1>
            <p className="text-[11px] text-slate-500">Enneigement par tronçon</p>
          </div>
        </header>

        <MapView
          data={data}
          n={n}
          statuses={statuses}
          selected={selected}
          hovered={hovered}
          onHover={setHovered}
          onSelect={open}
        />

        <div className="pointer-events-none absolute bottom-3 left-3 z-20 lg:top-4 lg:bottom-auto lg:left-4">
          <Legend />
        </div>
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 hidden lg:bottom-[150px] lg:left-4 lg:block">
          <NowCard data={data} n={n} />
        </div>

        <TimeBar
          data={data}
          n={n}
          playing={playing}
          speed={speed}
          onScrub={scrub}
          onTogglePlay={togglePlay}
          onSpeed={() => setSpeed((s) => (s >= 4 ? 1 : s * 2))}
        />

        {selectedPiste && (
          <PisteDialog
            key={selectedPiste.id}
            data={data}
            piste={selectedPiste}
            n={n}
            status={statuses[selectedPiste.id]}
            onClose={close}
            onScrub={scrub}
          />
        )}
      </main>
    </div>
  );
}

function Logo({ small }: { small?: boolean }) {
  const s = small ? 32 : 40;
  const gid = useId();
  return (
    <svg width={s} height={s} viewBox="0 0 40 40" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#38bdf8" />
          <stop offset="1" stopColor="#0369a1" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill={`url(#${gid})`} />
      <path d="M5 31 L15 15 L20 22 L25 13 L35 31 Z" fill="#fff" opacity="0.95" />
      <path d="M12.5 19 L15 15 L17.6 18.6 L15.6 20.2 L14.2 18.8 Z M22.6 16.9 L25 13 L27.6 17.4 L25.8 18.6 L24.3 17.2 Z" fill="#bae6fd" />
      <path d="M5 31 L35 31" stroke="#0c4a6e" strokeOpacity="0.25" />
    </svg>
  );
}

function StationSummary({ counts, total }: { counts: Record<Status, number>; total: number }) {
  const order: Status[] = ["ok", "watch", "critical"];
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
      <div className="flex items-baseline justify-between">
        <p className="text-sm text-slate-600">
          <span className="tabular text-2xl font-semibold tracking-tight text-slate-900">{counts.ok}</span>
          <span className="text-slate-400"> / {total}</span> pistes bien enneigées
        </p>
        <p className="text-xs text-slate-400">seuil 40 cm</p>
      </div>
      <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {order.map((s) =>
          counts[s] > 0 ? (
            <div
              key={s}
              className="h-full transition-[flex-grow] duration-500"
              style={{ flexGrow: counts[s], background: STATUS_COLOR[s] }}
            />
          ) : null,
        )}
      </div>
    </div>
  );
}

function Method() {
  return (
    <details className="group mt-6 rounded-2xl bg-white/60 p-4 text-[13px] leading-relaxed text-slate-600 ring-1 ring-slate-900/5">
      <summary className="cursor-pointer list-none font-medium text-slate-800 marker:hidden">
        <span className="mr-1 inline-block transition group-open:rotate-90">›</span> Comment c&apos;est calculé
      </summary>
      <ul className="mt-3 list-disc space-y-1.5 pl-5">
        <li>Les sources météo (mesurées à 2 000 m) sont fusionnées heure par heure selon leur poids.</li>
        <li>La température baisse de 0,65 °C par 100 m ; au-dessus de 1 °C, la précipitation tombe en pluie.</li>
        <li>Les chutes augmentent avec l&apos;altitude (+8 % par 100 m).</li>
        <li>Par vent ≥ 20 km/h, la neige s&apos;accumule sous le vent et est emportée des versants exposés.</li>
        <li>La fonte croît avec la température et l&apos;ensoleillement des versants sud ; le manteau se tasse de 0,15 %/h.</li>
        <li>Le même calcul source par source donne la fourchette d&apos;incertitude.</li>
      </ul>
    </details>
  );
}
