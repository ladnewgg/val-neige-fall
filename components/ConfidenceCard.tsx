import type { AppData } from "./ValNeigeApp";
import { CONFIDENCE_COLOR, CONFIDENCE_LABEL, fmtNum } from "@/lib/format";

/** Accord des sources sur les 24 h qui précèdent l'instant choisi. */
export default function ConfidenceCard({ data, n }: { data: AppData; n: number }) {
  const c = data.confidence[n];
  const max = Math.max(1, ...Object.values(c.totals));
  return (
    <section aria-labelledby="conf-title" className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
      <div className="flex items-center justify-between gap-3">
        <p id="conf-title" className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <span className="relative flex h-2.5 w-2.5" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-40 motion-reduce:hidden" style={{ background: CONFIDENCE_COLOR[c.level] }} />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ background: CONFIDENCE_COLOR[c.level] }} />
          </span>
          <span>{`Confiance : ${CONFIDENCE_LABEL[c.level]}`}</span>
        </p>
        <p className="tabular text-xs text-slate-500">écart {fmtNum(c.spreadCm, 1)} cm</p>
      </div>
      <p className="mt-1 text-xs text-slate-500">Cumul de neige annoncé par chaque source sur les 24 h précédentes</p>
      <ul className="mt-3 space-y-2">
        {data.station.sources.map((s) => {
          const v = c.totals[s.id] ?? 0;
          return (
            <li key={s.id} className="grid grid-cols-[minmax(0,9.5rem)_1fr_3.5rem] items-center gap-2 text-xs">
              <span className="truncate text-slate-600" title={s.name}>
                <span className="font-medium text-slate-800">{s.name.split(" (")[0]}</span>
                <span className="text-slate-400"> · {Math.round(s.weight * 100)} %</span>
              </span>
              <span className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <span
                  className="block h-full rounded-full transition-[width] duration-300"
                  style={{ width: `${(v / max) * 100}%`, background: data.sourceColor[s.id] }}
                />
              </span>
              <span className="tabular text-right text-slate-700">{fmtNum(v, 1)} cm</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
