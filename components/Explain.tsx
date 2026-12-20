import type { AppData } from "./ValNeigeApp";
import type { TimelineSegment } from "@/lib/service";
import { LAPSE, OROG, SUN_K, Z_REF, solarExposure, statusOf } from "@/lib/model";
import { STATUS_COLOR, cardinal, fmtNum, fmtSigned } from "@/lib/format";

interface Factor {
  key: string;
  icon: string;
  title: string;
  detail: string;
  impact: number;
}

/** « Pourquoi ce tronçon a cette hauteur » : bilan depuis le début et facteurs dominants. */
export default function Explain({
  data,
  seg,
  segs,
  n,
  isWeakest,
}: {
  data: AppData;
  seg: TimelineSegment;
  segs: TimelineSegment[];
  n: number;
  isWeakest: boolean;
}) {
  let snow = 0;
  let melt = 0;
  let wind = 0;
  let rainH = 0;
  let rainLost = 0;
  let meltH = 0;
  const dz = seg.altitudeMid - Z_REF;
  for (let i = 0; i < n; i++) {
    snow += seg.snow[i];
    melt += seg.meltEff[i];
    wind += seg.windDelta[i];
    if (seg.rain[i]) {
      rainH++;
      rainLost += Math.max(0, data.weather[i].snowfallCm * (1 + OROG * dz));
    }
    if (seg.tz[i] > 0) meltH++;
  }
  const initial = seg.initialDepthCm;
  const current = seg.depth[n];
  const compact = Math.max(0, initial + snow - melt - current);
  const avg = segs.reduce((a, s) => a + s.depth[n], 0) / segs.length;

  const factors: Factor[] = [];
  const oroShare = snow * ((OROG * dz) / (1 + OROG * dz));
  factors.push({
    key: "alt",
    icon: "⛰",
    title: dz >= 0 ? `Altitude ${fmtNum(seg.altitudeMid)} m` : `Basse altitude (${fmtNum(seg.altitudeMid)} m)`,
    detail:
      `${fmtNum(Math.abs(LAPSE * dz), 1)} °C ${dz >= 0 ? "plus froid" : "plus doux"} qu'à 2 000 m, ` +
      `chutes ${dz >= 0 ? "majorées" : "réduites"} de ${fmtNum(Math.abs(OROG * dz) * 100)} %.`,
    impact: oroShare,
  });
  if (rainH > 0) {
    factors.push({
      key: "rain",
      icon: "☂",
      title: `${rainH} h de pluie au lieu de neige`,
      detail: "Au-dessus de 1 °C sur le tronçon, les précipitations ne tiennent pas.",
      impact: -rainLost,
    });
  }
  const sun = solarExposure(seg.aspectDeg);
  if (melt > 0.3 || sun > 0.6) {
    factors.push({
      key: "melt",
      icon: "☀",
      title: `Versant ${cardinal(seg.aspectDeg).toLowerCase()}${sun > 0.6 ? ", très ensoleillé" : sun < 0.25 ? ", à l'ombre" : ""}`,
      detail:
        melt > 0.3
          ? `${meltH} h au-dessus de 0 °C ont fait fondre ${fmtNum(melt, 1)} cm` +
            (sun > 0.25 ? ` ; le soleil majore la fonte jusqu'à +${fmtNum(SUN_K * sun * 100)} %.` : ".")
          : `Pas de fonte pour l'instant, mais le soleil la majorerait jusqu'à +${fmtNum(SUN_K * sun * 100)} %.`,
      impact: -melt,
    });
  }
  if (Math.abs(wind) >= 0.3) {
    factors.push({
      key: "wind",
      icon: "≋",
      title: wind > 0 ? "Sous le vent : accumulation" : "Face au vent : neige soufflée",
      detail:
        wind > 0
          ? `Le vent a déposé ${fmtNum(wind, 1)} cm de plus sur ce versant ${cardinal(seg.aspectDeg).toLowerCase()}.`
          : `Le vent a emporté ${fmtNum(-wind, 1)} cm de la neige tombée.`,
      impact: wind,
    });
  }
  factors.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  const steps = [
    { label: "Au départ", value: initial, kind: "base" as const },
    { label: "Chutes", value: snow, kind: "plus" as const },
    { label: "Fonte", value: -melt, kind: "minus" as const },
    { label: "Tassement", value: -compact, kind: "minus" as const },
  ];
  const scaleMax = Math.max(initial + snow, initial, 1);
  let acc = 0;
  const st = statusOf(current);

  return (
    <section className="mt-6 rounded-2xl bg-slate-50 p-4" aria-labelledby="why-title">
      <h3 id="why-title" className="text-sm font-semibold text-slate-900">
        Pourquoi « {seg.name} » a {fmtNum(current)} cm de neige
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">
        {isWeakest
          ? segs.length > 1
            ? "C'est le tronçon le moins enneigé : il fixe la hauteur minimale de la piste."
            : "Unique tronçon de la piste."
          : current < avg
            ? `${fmtNum(avg - current)} cm de moins que la moyenne de la piste.`
            : `${fmtNum(current - avg)} cm de plus que la moyenne de la piste.`}{" "}
        Bilan depuis le début de la période :
      </p>

      {/* Cascade : départ → chutes → fonte → tassement → maintenant */}
      <div className="mt-3 space-y-1.5" role="list">
        {steps.map((s) => {
          const from = s.kind === "base" ? 0 : acc;
          const to = s.kind === "base" ? s.value : acc + s.value;
          acc = to;
          const left = (Math.min(from, to) / scaleMax) * 100;
          const width = (Math.abs(to - from) / scaleMax) * 100;
          const color = s.kind === "base" ? "#94a3b8" : s.kind === "plus" ? "#38bdf8" : s.label === "Fonte" ? "#fb923c" : "#cbd5e1";
          return (
            <div key={s.label} role="listitem" className="grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-2 text-xs">
              <span className="text-slate-600">{s.label}</span>
              <span className="relative h-3 rounded-sm">
                <span className="absolute inset-y-0 rounded-sm transition-all duration-300" style={{ left: `${left}%`, width: `${Math.max(width, 0.6)}%`, background: color }} />
              </span>
              <span className="tabular text-right text-slate-700">{s.kind === "base" ? fmtNum(s.value) : fmtSigned(s.value)}</span>
            </div>
          );
        })}
        <div role="listitem" className="grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-2 border-t border-slate-200 pt-1.5 text-xs">
          <span className="font-medium text-slate-900">Maintenant</span>
          <span className="relative h-3 rounded-sm">
            <span className="absolute inset-y-0 left-0 rounded-sm transition-all duration-300" style={{ width: `${(current / scaleMax) * 100}%`, background: STATUS_COLOR[st] }} />
          </span>
          <span className="tabular text-right font-semibold text-slate-900">{fmtNum(current)}</span>
        </div>
      </div>

      <ul className="mt-4 space-y-2.5">
        {factors.slice(0, 4).map((f) => (
          <li key={f.key} className="flex gap-3">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-sm text-slate-600 ring-1 ring-slate-200" aria-hidden>
              {f.icon}
            </span>
            <span className="min-w-0 flex-1 text-xs leading-relaxed text-slate-600">
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-medium text-slate-900">{f.title}</span>
                {Math.abs(f.impact) >= 0.5 && (
                  <span className={`tabular shrink-0 font-semibold ${f.impact > 0 ? "text-sky-700" : "text-orange-600"}`}>
                    {fmtSigned(f.impact)} cm
                  </span>
                )}
              </span>
              {f.detail}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
