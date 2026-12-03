import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Pruebas unitarias de apps/web (lógica de src/lib). Las de navegador siguen en Playwright (e2e/), fuera de Vitest.
export default defineConfig({
  resolve: {
    // Mismo alias que tsconfig.json: "@/*" -> "./src/*".
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['src/**/__pruebas__/*.test.mts'],
    exclude: ['e2e/**', 'node_modules/**', '.next/**'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**/*.ts'],
      reporter: ['text', 'html'],
    },
  },
});
