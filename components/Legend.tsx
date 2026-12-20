import { STATUS_COLOR, STATUS_LABEL, STATUS_RANGE } from "@/lib/format";
import type { Status } from "@/lib/model";

const ORDER: Status[] = ["ok", "watch", "critical"];

export default function Legend() {
  return (
    <section
      aria-label="Légende"
      className="pointer-events-auto rounded-2xl bg-white/90 px-3 py-2 shadow-sm sm:p-3 ring-1 ring-slate-900/5 backdrop-blur"
    >
      <ul className="flex gap-3 sm:flex-col sm:gap-1.5">
        {ORDER.map((s) => (
          <li key={s} className="flex items-center gap-1.5 text-[12px] sm:gap-2.5 sm:text-[13px]">
            <span className="h-1.5 w-3 rounded-full sm:w-6" style={{ background: STATUS_COLOR[s] }} aria-hidden />
            <span className="font-medium text-slate-800">{STATUS_LABEL[s]}</span>
            <span className="tabular ml-auto hidden pl-3 text-xs text-slate-400 sm:inline">{STATUS_RANGE[s]}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 hidden border-t border-slate-100 pt-2 text-[11px] leading-snug text-slate-500 sm:block">
        Couleur : hauteur minimale de la piste
        <br />
        Épaisseur : hauteur sur le tronçon
      </p>
    </section>
  );
}
