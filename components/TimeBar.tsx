import { useMemo } from "react";
import type { AppData } from "./ValNeigeApp";
import { fmtDateTimeLong, fmtDay, fmtHour, hourMs, localHour } from "@/lib/format";

const THUMB = 18;

export default function TimeBar({
  data,
  n,
  playing,
  speed,
  onScrub,
  onTogglePlay,
  onSpeed,
}: {
  data: AppData;
  n: number;
  playing: boolean;
  speed: number;
  onScrub: (n: number) => void;
  onTogglePlay: () => void;
  onSpeed: () => void;
}) {
  const H = data.station.hours;
  const ms = hourMs(data.startMs, n);

  // Histogramme des chutes fusionnées + bandes de nuit.
  const { bars, nights, days, spans, maxSnow } = useMemo(() => {
    const maxSnow = Math.max(0.5, ...data.weather.map((w) => w.snowfallCm));
    const bars = data.weather.map((w, i) => ({ i, h: w.snowfallCm / maxSnow, rain: w.temperatureC > 1 && w.snowfallCm > 0 }));
    const nights: [number, number][] = [];
    let s: number | null = null;
    for (let i = 0; i <= H; i++) {
      const h = localHour(hourMs(data.startMs, i));
      const night = h < 8 || h >= 17;
      if (night && s === null) s = i;
      if ((!night || i === H) && s !== null) {
        nights.push([s, i]);
        s = null;
      }
    }
    const days: number[] = [];
    for (let i = 0; i <= H; i++) if (localHour(hourMs(data.startMs, i)) === 0) days.push(i);
    const bounds = [0, ...days.filter((d) => d > 0 && d < H), H];
    const spans = bounds.slice(1).map((b, k) => [bounds[k], b] as [number, number]);
    return { bars, nights, days, spans, maxSnow };
  }, [data, H]);

  const x = (i: number) => `calc(${THUMB / 2}px + (100% - ${THUMB}px) * ${i / H})`;
  const pct = (i: number) => (i / H) * 100;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(15_23_42/0.25)] backdrop-blur lg:absolute lg:inset-x-4 lg:bottom-4 lg:rounded-2xl lg:border-0 lg:px-4 lg:pb-3 lg:ring-1 lg:ring-slate-900/5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={playing ? "Mettre en pause" : "Lire la semaine"}
          title={playing ? "Pause (espace)" : "Lire la semaine (espace)"}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-900 text-white shadow-sm transition hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 active:scale-95"
        >
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><rect x="2" y="1" width="3.5" height="12" rx="1" fill="currentColor" /><rect x="8.5" y="1" width="3.5" height="12" rx="1" fill="currentColor" /></svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><path d="M3 1.5v11a.8.8 0 0 0 1.2.7l9-5.5a.8.8 0 0 0 0-1.4l-9-5.5A.8.8 0 0 0 3 1.5Z" fill="currentColor" /></svg>
          )}
        </button>
        <button
          type="button"
          onClick={onSpeed}
          aria-label={`Vitesse de lecture ×${speed}`}
          className="tabular h-7 shrink-0 rounded-full px-2 text-xs font-semibold text-slate-500 ring-1 ring-slate-200 transition hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-sky-500"
        >
          ×{speed}
        </button>
        <div className="min-w-0 flex-1" aria-live="off">
          <p className="tabular truncate text-[15px] font-semibold tracking-tight text-slate-900">
            {fmtDay(ms)} <span className="text-slate-400">·</span> {fmtHour(ms)}
          </p>
          <p className="tabular text-[11px] text-slate-500">
            {n === 0 ? "Début de la période" : n === H ? "Fin de la période · dernière estimation" : `J+${Math.floor(n / 24)} · ${n} h écoulées sur ${H}`}
          </p>
        </div>
        <div className="hidden items-center gap-3 text-[11px] text-slate-500 sm:flex">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-1.5 rounded-sm bg-sky-400" aria-hidden />neige (max {maxSnow.toFixed(1).replace(".", ",")} cm/h)</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-1.5 rounded-sm bg-rose-300" aria-hidden />pluie</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-slate-200" aria-hidden />nuit</span>
        </div>
      </div>

      <div className="relative mt-2 h-14">
        {/* Fond : nuit + histogramme */}
        <div className="absolute inset-y-1 overflow-hidden rounded-lg bg-slate-50" style={{ left: THUMB / 2, right: THUMB / 2 }} aria-hidden>
          {nights.map(([a, b]) => (
            <div key={a} className="absolute inset-y-0 bg-slate-200/60" style={{ left: `${pct(a)}%`, width: `${pct(b - a)}%` }} />
          ))}
          <div className="absolute inset-y-0 bg-sky-100/70 transition-[width] duration-150" style={{ left: 0, width: `${pct(n)}%` }} />
          {bars.map((b) =>
            b.h > 0 ? (
              <div
                key={b.i}
                className={`absolute bottom-0 rounded-t-[1px] ${b.rain ? "bg-rose-300" : b.i < n ? "bg-sky-500" : "bg-sky-300"}`}
                style={{ left: `${pct(b.i)}%`, width: `${Math.max(0.35, pct(1) - 0.1)}%`, height: `${Math.max(6, b.h * 88)}%` }}
              />
            ) : null,
          )}
          {days.map((d) => (
            <div key={d} className="absolute inset-y-0 w-px bg-slate-300" style={{ left: `${pct(d)}%` }} />
          ))}
        </div>
        <input
          type="range"
          className="time-range relative"
          min={0}
          max={H}
          step={1}
          value={n}
          aria-label="Date"
          aria-valuetext={fmtDateTimeLong(ms)}
          onChange={(e) => onScrub(Number(e.target.value))}
        />
      </div>
      <div className="relative mt-1 h-4 text-[11px] text-slate-500" aria-hidden>
        {spans.map(([a, b]) =>
          b - a >= 10 ? (
            <span key={a} className="tabular absolute -translate-x-1/2 whitespace-nowrap" style={{ left: x((a + b) / 2) }}>
              <span className="sm:hidden">{fmtDay(hourMs(data.startMs, a)).split(" ").slice(0, 2).join(" ")}</span>
              <span className="hidden sm:inline">{fmtDay(hourMs(data.startMs, a))}</span>
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}
