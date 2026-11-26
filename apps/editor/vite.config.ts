import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Flatten CSS nesting (the course styles use it) for older browsers.
  build: { cssTarget: ['chrome100', 'safari15', 'firefox100'] },
  server: {
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
});
