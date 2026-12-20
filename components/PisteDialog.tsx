"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { AppData } from "./ValNeigeApp";
import type { TimelinePiste, TimelineSegment } from "@/lib/service";
import { statusOf, type Status } from "@/lib/model";
import { DIFFICULTY, STATUS_COLOR, STATUS_PHRASE, cardinal, fmtDateTime, fmtNum, hourMs } from "@/lib/format";
import { DifficultyMark } from "./PisteList";
import DepthChart, { type ChartSource } from "./DepthChart";
import Explain from "./Explain";

export default function PisteDialog({
  data,
  piste,
  n,
  status,
  onClose,
  onScrub,
}: {
  data: AppData;
  piste: TimelinePiste;
  n: number;
  status: Status;
  onClose: () => void;
  onScrub: (n: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [segId, setSegId] = useState<string | null>(null);
  const segs = useMemo(
    () => piste.segmentIds.map((id) => data.segments.find((s) => s.id === id)!),
    [piste, data.segments],
  );

  useEffect(() => {
    ref.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const seg = segs.find((s) => s.id === segId) ?? null;
  const weakest = segs.reduce((a, b) => (b.depth[n] < a.depth[n] ? b : a));
  const explained = seg ?? weakest;

  const chart = useMemo(() => {
    const srcs = data.station.sources;
    if (seg) {
      return {
        label: `Tronçon « ${seg.name} »`,
        main: seg.depth,
        snow: seg.snow,
        sources: srcs.map<ChartSource>((s) => ({ id: s.id, name: s.name.split(" (")[0], color: data.sourceColor[s.id], values: seg.bySource[s.id] })),
      };
    }
    return {
      label: "Hauteur minimale de la piste",
      main: piste.depthMin,
      snow: segs[0].snow.map((_, i) => segs.reduce((a, s) => a + s.snow[i], 0) / segs.length),
      sources: srcs.map<ChartSource>((s) => ({
        id: s.id,
        name: s.name.split(" (")[0],
        color: data.sourceColor[s.id],
        values: piste.depthMin.map((_, k) => Math.min(...segs.map((g) => g.bySource[s.id][k]))),
      })),
    };
  }, [seg, segs, piste, data]);

  const min = piste.depthMin[n];
  const titleId = `dialog-title-${piste.id}`;

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="anim-sheet fixed inset-x-0 top-[8dvh] bottom-0 z-40 flex flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl ring-1 ring-slate-900/10 outline-none lg:absolute lg:inset-x-auto lg:top-4 lg:right-4 lg:bottom-[168px] lg:w-[480px] lg:rounded-3xl"
    >
      <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-slate-200 lg:hidden" aria-hidden />
      <header className="flex items-start gap-3 border-b border-slate-100 px-5 pt-4 pb-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <DifficultyMark d={piste.difficulty} size={10} />
            Piste {DIFFICULTY[piste.difficulty].label.toLowerCase()} · {fmtDateTime(hourMs(data.startMs, n))}
          </p>
          <h2 id={titleId} className="mt-0.5 truncate text-xl font-semibold tracking-tight text-slate-900">
            {piste.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-sky-500"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
            <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-8">
        {/* Indicateurs clés */}
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Minimum" value={`${Math.round(min)} cm`} color={STATUS_COLOR[status]} strong />
          <Stat label="Moyenne" value={`${Math.round(piste.depthAvg[n])} cm`} />
          <Stat label="Fraîche 24 h" value={`+${fmtNum(piste.fresh24h[n])} cm`} color="#0369a1" />
        </div>
        <p className="mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium" style={{ background: `${STATUS_COLOR[status]}14`, color: "#0f172a" }}>
          <span className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[status] }} aria-hidden />
          {STATUS_PHRASE[status]}
          <span className="font-normal text-slate-500">· limité par « {weakest.name} »</span>
        </p>

        {/* Courbe */}
        <section className="mt-5" aria-labelledby="chart-title">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h3 id="chart-title" className="text-sm font-semibold text-slate-900">{chart.label}</h3>
            {seg && (
              <button type="button" onClick={() => setSegId(null)} className="text-xs font-medium text-sky-700 hover:underline">
                Voir toute la piste
              </button>
            )}
          </div>
          <DepthChart main={chart.main} sources={chart.sources} snow={chart.snow} n={n} startMs={data.startMs} onScrub={onScrub} label={chart.label} />
          <p className="mt-1 text-[11px] text-slate-400">Glissez sur la courbe pour changer l&apos;instant.</p>
        </section>

        {/* Tronçons */}
        <section className="mt-6" aria-labelledby="segs-title">
          <h3 id="segs-title" className="mb-2 text-sm font-semibold text-slate-900">
            Tronçons <span className="font-normal text-slate-400">du haut vers le bas</span>
          </h3>
          <ol className="relative">
            {segs.map((s, i) => (
              <SegmentRow
                key={s.id}
                s={s}
                n={n}
                last={i === segs.length - 1}
                active={segId === s.id}
                onClick={() => setSegId(segId === s.id ? null : s.id)}
              />
            ))}
          </ol>
        </section>

        <Explain data={data} seg={explained} segs={segs} n={n} isWeakest={explained.id === weakest.id} />
      </div>
    </div>
  );
}

function Stat({ label, value, color, strong }: { label: string; value: string; color?: string; strong?: boolean }) {
  return (
    <div className="rounded-2xl bg-slate-50 px-3 py-2.5">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className={`tabular mt-0.5 tracking-tight ${strong ? "text-2xl font-semibold" : "text-lg font-medium"}`} style={{ color: color ?? "#0f172a" }}>
        {value}
      </p>
    </div>
  );
}

function SegmentRow({ s, n, last, active, onClick }: { s: TimelineSegment; n: number; last: boolean; active: boolean; onClick: () => void }) {
  const st = statusOf(s.depth[n]);
  const fresh = s.fresh24h[n];
  return (
    <li className="relative pl-6">
      {!last && <span className="absolute top-5 bottom-[-6px] left-[7px] w-0.5 bg-slate-200" aria-hidden />}
      <span
        className="absolute top-[14px] left-[2px] h-3 w-3 rounded-full ring-4 ring-white transition-colors duration-500"
        style={{ background: STATUS_COLOR[st] }}
        aria-hidden
      />
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition focus-visible:outline-2 focus-visible:outline-sky-500 ${active ? "bg-slate-900 text-white" : "hover:bg-slate-50"}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{s.name}</span>
          <span className={`tabular block text-[11px] ${active ? "text-slate-300" : "text-slate-500"}`}>
            {fmtNum(s.altitudeTop)}–{fmtNum(s.altitudeBottom)} m · {cardinal(s.aspectDeg)} · {s.slopeDeg}°
          </span>
        </span>
        {fresh >= 0.5 && <span className={`tabular text-[11px] ${active ? "text-sky-300" : "text-sky-700"}`}>+{fmtNum(fresh)} frais</span>}
        <span className="tabular w-14 text-right text-base font-semibold" style={{ color: active ? "#fff" : st === "ok" ? "#0f172a" : STATUS_COLOR[st] }}>
          {`${Math.round(s.depth[n])} cm`}
        </span>
      </button>
    </li>
  );
}
