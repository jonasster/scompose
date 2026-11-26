import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Builds the standalone learner player that goes inside every SCORM package:
// dist/player.js (IIFE, React bundled in) + dist/player.css.
export default defineConfig({
  plugins: [react()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2019',
    // Flatten CSS nesting (the course styles use it) so packages also work in older LMS browsers.
    cssTarget: ['chrome100', 'safari15', 'firefox100'],
    lib: {
      entry: 'src/standalone.tsx',
      formats: ['iife'],
      name: 'ScomposerPlayer',
      fileName: () => 'player.js',
      cssFileName: 'player',
    },
  },
});
