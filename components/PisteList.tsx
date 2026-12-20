import type { AppData } from "./ValNeigeApp";
import type { Status } from "@/lib/model";
import { DIFFICULTY, STATUS_COLOR, fmtNum } from "@/lib/format";
import type { Difficulty } from "@/lib/model";
import { Flake } from "./NowCard";

const GAUGE_MAX = 150;

export default function PisteList({
  data,
  n,
  statuses,
  selected,
  hovered,
  onHover,
  onSelect,
}: {
  data: AppData;
  n: number;
  statuses: Record<string, Status>;
  selected: string | null;
  hovered: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {data.pistes.map((p) => {
        const status = statuses[p.id];
        const min = p.depthMin[n];
        const fresh = p.fresh24h[n];
        const prev = p.depthMin[Math.max(0, n - 24)];
        const trend = min - prev;
        const segs = data.segments.filter((s) => s.pisteId === p.id);
        const top = Math.max(...segs.map((s) => s.altitudeTop));
        const bottom = Math.min(...segs.map((s) => s.altitudeBottom));
        const active = selected === p.id;
        const hot = hovered === p.id;
        return (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => onSelect(p.id)}
              onMouseEnter={() => onHover(p.id)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(p.id)}
              onBlur={() => onHover(null)}
              aria-haspopup="dialog"
              aria-expanded={active}
              className={`group relative w-full overflow-hidden rounded-2xl bg-white py-3 pr-4 pl-5 text-left shadow-sm ring-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                active ? "ring-2 ring-slate-900" : hot ? "ring-slate-300" : "ring-slate-900/5 hover:ring-slate-300"
              }`}
            >
              <span
                className="absolute inset-y-0 left-0 w-1.5 transition-colors duration-500"
                style={{ background: STATUS_COLOR[status] }}
                aria-hidden
              />
              <span className="flex items-start gap-3">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <DifficultyMark d={p.difficulty} />
                    <span className="truncate font-medium text-slate-900">{p.name}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    {DIFFICULTY[p.difficulty].label} · {fmtNum(top)} → {fmtNum(bottom)} m · {segs.length} tronçons
                  </span>
                </span>
                <span className="text-right">
                  <span className="tabular block text-lg leading-tight font-semibold tracking-tight" style={{ color: status === "ok" ? "#0f172a" : STATUS_COLOR[status] }}>
                    {`${Math.round(min)} cm`}
                  </span>
                  <span className="tabular block text-[11px] text-slate-400">
                    {Math.abs(trend) >= 0.5 ? (
                      <span className={trend > 0 ? "text-sky-600" : "text-slate-500"}>
                        {trend > 0 ? "▲" : "▼"} {fmtNum(Math.abs(trend))} en 24 h
                      </span>
                    ) : (
                      "stable"
                    )}
                  </span>
                </span>
              </span>
              <span className="mt-2.5 flex items-center gap-3">
                <Gauge value={min} status={status} />
                <span
                  className={`tabular flex w-[4.5rem] shrink-0 items-center justify-end gap-1 text-xs ${fresh >= 0.5 ? "text-sky-700" : "text-slate-300"}`}
                  title="Neige fraîche sur 24 h (moyenne des tronçons)"
                >
                  <Flake active={fresh >= 0.5} size={13} />
                  +{fmtNum(fresh)}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Gauge({ value, status }: { value: number; status: Status }) {
  return (
    <span className="relative h-1.5 flex-1 rounded-full bg-slate-100" aria-hidden>
      <span
        className="absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-300"
        style={{ width: `${Math.min(100, (value / GAUGE_MAX) * 100)}%`, background: STATUS_COLOR[status] }}
      />
      {[20, 40].map((t) => (
        <span key={t} className="absolute -top-0.5 h-2.5 w-px bg-slate-300" style={{ left: `${(t / GAUGE_MAX) * 100}%` }} />
      ))}
    </span>
  );
}

export function DifficultyMark({ d, size = 12 }: { d: Difficulty; size?: number }) {
  const c = DIFFICULTY[d].color;
  // Pictogrammes des pistes françaises : rond (verte/bleue/rouge), losange noir.
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden className="shrink-0">
      {d === "black" ? <rect x="2" y="2" width="8" height="8" transform="rotate(45 6 6)" fill={c} /> : <circle cx="6" cy="6" r="5" fill={c} />}
    </svg>
  );
}
