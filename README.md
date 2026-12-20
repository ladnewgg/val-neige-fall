# Val Neige

**Démo en ligne : <https://fall.saloum.fr>**

Ce POC est l'une des deux implémentations construites lors d'une comparaison faite avec [skill-benchmark](https://github.com/ladnewgg/skill-benchmark) : même prompt, mêmes données figées, deux configurations d'agents de code. L'autre implémentation : [val-neige-snow](https://github.com/ladnewgg/val-neige-snow) (<https://snow.saloum.fr>).

POC de suivi de l'enneigement par tronçon de piste, à partir de plusieurs sources météo.

```bash
npm run dev        # http://localhost:3000
npx tsc --noEmit
npm run lint
```

## Architecture

- `data/` : données figées (station, météo horaire par source). Chargées dans SQLite (better-sqlite3, en mémoire) au démarrage (`instrumentation.ts` → `lib/db.ts`).
- `lib/model.ts` : modèle de neige (fusion des sources, gradient thermique, pluie/neige, vent, fonte, tassement). Module pur.
- `lib/service.ts` : calculs servis par l'API (simulation de toute la semaine mise en cache, par fusion et par source).
- `app/api/*` : `station`, `pistes`, `pistes/:id`, `segments/:id/series`, `sources`, plus `timeline` (toute la semaine heure par heure, pour l'interface).
- `components/` : interface (carte MapLibre avec relief 3D, timeline animée, panneau piste avec courbe et bande d'incertitude, explication « pourquoi »).

La page reçoit toute la semaine dès le rendu serveur, ce qui rend le curseur et la lecture animée instantanés. Les valeurs affichées sont exactement celles de l'API (mêmes arrondis).

Carte : fond OpenFreeMap (positron) + relief Terrarium. Sans réseau, les pistes restent tracées sur un fond uni. Sur un GPU logiciel, la carte passe en 2D ; sans WebGL, un plan schématique SVG prend le relais.
