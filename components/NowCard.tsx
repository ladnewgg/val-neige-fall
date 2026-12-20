import type { AppData } from "./ValNeigeApp";
import { fmtNum, cardinal } from "@/lib/format";

/** Météo fusionnée à 2 000 m pour l'heure qui vient de s'écouler. */
export default function NowCard({ data, n }: { data: AppData; n: number }) {
  const w = data.weather[Math.max(0, n - 1)];
  const snowing = w.snowfallCm >= 0.05 && w.temperatureC <= 1;
  return (
    <div className="rounded-2xl bg-white/90 px-4 py-3 shadow-sm ring-1 ring-slate-900/5 backdrop-blur">
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Météo à 2 000 m</p>
      <div className="mt-1.5 flex items-center gap-4 text-sm text-slate-700">
        <span className="tabular text-xl font-semibold tracking-tight text-slate-900">{fmtNum(w.temperatureC, 1)} °C</span>
        <span className="flex items-center gap-1.5" title="Chute de neige sur l'heure">
          <Flake active={snowing} />
          <span className="tabular">{fmtNum(w.snowfallCm, 1)} cm/h</span>
        </span>
        <span className="flex items-center gap-1.5" title={`Vent venant du ${cardinal(w.windDirDeg)}`}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden style={{ transform: `rotate(${w.windDirDeg + 180}deg)` }} className="transition-transform duration-300">
            <path d="M8 1.5 L12 11 L8 9 L4 11 Z" fill={w.windSpeedKmh >= 20 ? "#0284c7" : "#94a3b8"} />
          </svg>
          <span className="tabular">{fmtNum(w.windSpeedKmh)} km/h {cardinal(w.windDirDeg, true)}</span>
        </span>
        <span className="flex items-center gap-1.5" title="Ensoleillement">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <circle cx="8" cy="8" r="3.5" fill="#fbbf24" opacity={0.25 + 0.75 * w.sunshine} />
            <g stroke="#f59e0b" strokeWidth="1.4" strokeLinecap="round" opacity={0.2 + 0.8 * w.sunshine}>
              <path d="M8 1v1.6M8 13.4V15M1 8h1.6M13.4 8H15M3 3l1.1 1.1M11.9 11.9 13 13M3 13l1.1-1.1M11.9 4.1 13 3" />
            </g>
          </svg>
          <span className="tabular">{Math.round(w.sunshine * 100)} %</span>
        </span>
      </div>
    </div>
  );
}

export function Flake({ active = true, size = 16 }: { active?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden>
      <g stroke={active ? "#0284c7" : "#94a3b8"} strokeWidth="1.4" strokeLinecap="round" fill="none">
        <path d="M8 1.5v13M2.4 4.75l11.2 6.5M2.4 11.25l11.2-6.5" />
        <path d="M6.3 2.6 8 4l1.7-1.4M6.3 13.4 8 12l1.7 1.4" />
      </g>
    </svg>
  );
}
