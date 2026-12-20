"use client";

import { useEffect, useRef, useState } from "react";
import { STATUS_COLOR, fmtDateTime, fmtDay, fmtNum, hourMs, localHour } from "@/lib/format";

export interface ChartSource {
  id: string;
  name: string;
  color: string;
  values: number[];
}

const HEIGHT = 220;
const M = { top: 16, right: 12, bottom: 22, left: 34 };
const SNOW_H = 34;

/** Hauteur de neige dans le temps + fourchette des sources + chutes horaires. */
export default function DepthChart({
  main,
  sources,
  snow,
  n,
  startMs,
  onScrub,
  label,
}: {
  main: number[];
  sources: ChartSource[];
  snow: number[];
  n: number;
  startMs: number;
  onScrub: (n: number) => void;
  label: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(400);
  const [hover, setHover] = useState<number | null>(null);
  const dragging = useRef(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = main.length - 1;
  const lo = main.map((_, i) => Math.min(main[i], ...sources.map((s) => s.values[i])));
  const hi = main.map((_, i) => Math.max(main[i], ...sources.map((s) => s.values[i])));
  const yMax = Math.max(50, Math.ceil((Math.max(...hi) * 1.08) / 10) * 10);
  const innerW = width - M.left - M.right;
  const innerH = HEIGHT - M.top - M.bottom;
  const x = (i: number) => M.left + (i / H) * innerW;
  const y = (v: number) => M.top + innerH - (v / yMax) * innerH;
  const maxSnow = Math.max(0.5, ...snow);

  const line = (arr: number[]) => arr.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const band =
    hi.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("") +
    lo
      .map((v, i) => [i, v] as const)
      .reverse()
      .map(([i, v]) => `L${x(i).toFixed(1)},${y(v).toFixed(1)}`)
      .join("") +
    "Z";

  const ticks: number[] = [];
  const step = yMax > 150 ? 50 : yMax > 80 ? 25 : 10;
  for (let v = 0; v <= yMax; v += step) ticks.push(v);
  const days: number[] = [];
  for (let i = 0; i <= H; i++) if (localHour(hourMs(startMs, i)) === 0) days.push(i);

  const idxFromEvent = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * width;
    return Math.max(0, Math.min(H, Math.round(((px - M.left) / innerW) * H)));
  };

  const focus = hover ?? n;
  const tipLeft = Math.min(Math.max(x(focus), 90), width - 90);

  return (
    <div ref={wrapRef} className="relative select-none">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={`${label} : courbe de hauteur de neige sur la semaine, avec la fourchette des sources. Actuellement ${fmtNum(main[n])} cm.`}
        className="block touch-none"
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          onScrub(idxFromEvent(e));
        }}
        onPointerMove={(e) => {
          const i = idxFromEvent(e);
          setHover(i);
          if (dragging.current) onScrub(i);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerLeave={() => {
          setHover(null);
          dragging.current = false;
        }}
      >
        {/* Seuils */}
        {[
          [40, STATUS_COLOR.ok],
          [20, STATUS_COLOR.critical],
        ].map(([v, c]) =>
          (v as number) <= yMax ? (
            <g key={v}>
              <rect x={M.left} y={y(v as number)} width={innerW} height={Math.max(0, y(0) - y(v as number))} fill={c as string} opacity={0.05} />
              <line x1={M.left} x2={M.left + innerW} y1={y(v as number)} y2={y(v as number)} stroke={c as string} strokeDasharray="4 4" strokeWidth={1} opacity={0.8} />
            </g>
          ) : null,
        )}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={M.left + innerW} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={t === 0 ? 1 : 0.5} />
            <text x={M.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="tabular fill-slate-400 text-[10px]">
              {t}
            </text>
          </g>
        ))}
        <text x={M.left + 4} y={M.top + 2} dy="0.32em" className="fill-slate-400 text-[10px]">cm</text>
        {days.map((d) => (
          <g key={d}>
            <line x1={x(d)} x2={x(d)} y1={M.top} y2={y(0)} stroke="#e2e8f0" strokeWidth={0.5} />
            {d + 12 <= H && (
              <text x={x(d + 12)} y={HEIGHT - 6} textAnchor="middle" className="fill-slate-400 text-[10px]">
                {fmtDay(hourMs(startMs, d)).split(" ").slice(0, 2).join(" ")}
              </text>
            )}
          </g>
        ))}
        {/* Chutes horaires (barres en pied de graphique) */}
        {snow.map((s, i) =>
          s > 0.01 ? (
            <rect
              key={i}
              x={x(i)}
              width={Math.max(1, innerW / H - 0.4)}
              y={y(0) - (s / maxSnow) * SNOW_H}
              height={(s / maxSnow) * SNOW_H}
              fill={i < n ? "#7dd3fc" : "#e0f2fe"}
            />
          ) : null,
        )}
        <path d={band} fill="#0ea5e9" opacity={0.16} />
        {sources.map((s) => (
          <path key={s.id} d={line(s.values)} fill="none" stroke={s.color} strokeWidth={1} opacity={0.55} strokeDasharray="3 3" />
        ))}
        {/* Passé plein, futur atténué */}
        <clipPath id="past">
          <rect x={0} y={0} width={x(n)} height={HEIGHT} />
        </clipPath>
        <path d={line(main)} fill="none" stroke="#0f172a" strokeWidth={2} opacity={0.25} strokeLinejoin="round" />
        <path d={line(main)} fill="none" stroke="#0f172a" strokeWidth={2.25} clipPath="url(#past)" strokeLinejoin="round" />

        {hover !== null && hover !== n && <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={y(0)} stroke="#94a3b8" strokeWidth={1} />}
        <line x1={x(n)} x2={x(n)} y1={M.top - 4} y2={y(0)} stroke="#0f172a" strokeWidth={1.25} />
        <circle cx={x(n)} cy={y(main[n])} r={4.5} fill="#fff" stroke="#0f172a" strokeWidth={2} />
        {hover !== null && hover !== n && <circle cx={x(hover)} cy={y(main[hover])} r={3.5} fill="#0f172a" />}
      </svg>

      <div
        className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-slate-900/90 px-2.5 py-1.5 text-[11px] text-white shadow-lg transition-opacity"
        style={{ left: tipLeft, opacity: hover !== null ? 1 : 0 }}
        aria-hidden
      >
        <p className="font-medium">{fmtDateTime(hourMs(startMs, focus))}</p>
        <p className="tabular">
          <span className="font-semibold">{fmtNum(main[focus], 1)} cm</span>
          <span className="text-slate-400"> · {fmtNum(lo[focus])}–{fmtNum(hi[focus])}</span>
        </p>
      </div>

      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-slate-900" aria-hidden />
          Estimation
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-sky-500/20" aria-hidden />
          Fourchette des sources
        </li>
        {sources.map((s) => (
          <li key={s.id} className="tabular flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded" style={{ background: s.color }} aria-hidden />
            {s.name} {fmtNum(s.values[focus])}
          </li>
        ))}
      </ul>
    </div>
  );
}
