// Résumé de la couverture par projet, en Markdown, pour la page du run de CI.
// Lit coverage/coverage-summary.json, écrit par `pnpm test:coverage`.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

/** @typedef {{ covered: number, total: number }} Counter */
/** @typedef {Record<'branches' | 'functions' | 'lines' | 'statements', Counter>} Totals */

const METRICS = /** @type {const} */ (['lines', 'statements', 'branches', 'functions']);

/** @type {unknown} */
const raw = JSON.parse(readFileSync('coverage/coverage-summary.json', 'utf8'));
// Format fixe du reporter json-summary d'istanbul, que Vitest utilise.
const summary = /** @type {Record<string, Totals>} */ (raw);

/** @type {Map<string, Totals>} */
const projects = new Map();

for (const [file, totals] of Object.entries(summary)) {
  if (file === 'total') continue;

  // apps/gateway/src/... → apps/gateway
  const project = path.relative(process.cwd(), file).split(path.sep).slice(0, 2).join('/');
  const sum = projects.get(project) ?? {
    branches: { covered: 0, total: 0 },
    functions: { covered: 0, total: 0 },
    lines: { covered: 0, total: 0 },
    statements: { covered: 0, total: 0 },
  };

  for (const metric of METRICS) {
    sum[metric].covered += totals[metric].covered;
    sum[metric].total += totals[metric].total;
  }

  projects.set(project, sum);
}

/** @param {Counter} counter */
function percent({ covered, total }) {
  return total === 0 ? '—' : `${((covered / total) * 100).toFixed(1)} %`;
}

/** @param {string} name @param {Totals} totals */
function row(name, totals) {
  return `| ${name} | ${METRICS.map((metric) => percent(totals[metric])).join(' | ')} |`;
}

const total = summary['total'];
const lines = [
  '## Couverture des tests',
  '',
  '| Projet | Lignes | Instructions | Branches | Fonctions |',
  '| --- | ---: | ---: | ---: | ---: |',
  ...[...projects.keys()]
    .toSorted((a, b) => a.localeCompare(b))
    .map((name) => {
      const totals = projects.get(name);

      return totals === undefined ? '' : row(name, totals);
    }),
  ...(total === undefined ? [] : [row('**Total**', total)]),
  '',
  'Le rapport détaillé, fichier par fichier, est dans l’artefact « couverture ».',
];

process.stdout.write(`${lines.join('\n')}\n`);
