import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Las pruebas e2e usan los pedidos de ejemplo en memoria; no tocan MySQL.
    env: { USE_REAL_DB: 'false' },
  },
});
