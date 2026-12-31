import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/testy.ts'],
    clearMocks: true,
    // Vitest domyślnie opróżnia pliki CSS; test kolorów czyta surowy arkusz.
    css: { include: /\?raw$/ },
  },
});
