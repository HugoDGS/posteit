import { defineConfig } from 'vitest/config';

// Configuration commune de la couverture : `pnpm test:coverage` lance d'ici
// les tests de chaque app et package qui a un vitest.config.ts, et
// produit un seul rapport. `pnpm test` reste lancé projet par projet.
export default defineConfig({
  test: {
    coverage: {
      // Code généré par buf et ts-proto : il n'a pas à être testé.
      exclude: ['**/src/generated/**'],
      include: ['apps/*/src/**/*.{ts,tsx}', 'packages/*/src/**/*.ts'],
      provider: 'v8',
      // text : dans le terminal ; html : le rapport complet ;
      // json-summary : lu par la CI pour le résumé du run.
      reporter: ['text', 'html', 'json-summary'],
    },
    projects: ['apps/*/vitest.config.ts', 'packages/*/vitest.config.ts'],
  },
});
