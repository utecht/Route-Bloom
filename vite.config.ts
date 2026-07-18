import { defineConfig } from 'vite';

export default defineConfig({
  // Ride files are imported as asset URLs via import.meta.glob in src/data/load.ts
  assetsInclude: ['**/*.fit', '**/*.FIT', '**/*.gpx', '**/*.GPX'],
  server: {
    port: 5173,
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
});
