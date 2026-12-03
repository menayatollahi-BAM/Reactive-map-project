import { defineConfig } from 'vite';
import { cpSync } from 'node:fs';
import { resolve } from 'node:path';

// City data lives in /data (one JSON + one GeoJSON per city) and is fetched at
// runtime, so new cities need no code changes. The dev server serves it as-is;
// on build we copy it into dist/data.
const copyData = () => ({
  name: 'copy-city-data',
  closeBundle() {
    cpSync(resolve('data'), resolve('dist/data'), { recursive: true });
  },
});

export default defineConfig({
  // Relative base so the build works from any sub-path (e.g. GitHub Pages).
  base: './',
  plugins: [copyData()],
});
