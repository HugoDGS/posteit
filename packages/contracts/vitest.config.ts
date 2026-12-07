import { defineConfig } from 'vitest/config';

// Rend le package visible par la couverture lancée depuis la racine, qui
// réunit les projets ayant un vitest.config.ts.
export default defineConfig({
  test: {
    include: ['test/**/*.spec.ts'],
  },
});
