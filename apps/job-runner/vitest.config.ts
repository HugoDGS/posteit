import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC émet les métadonnées des décorateurs, dont l'injection de Nest a besoin :
// esbuild, utilisé par défaut par Vitest, ne le fait pas.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/**/*.spec.ts'],
  },
});
