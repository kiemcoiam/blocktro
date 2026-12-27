import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    outDir: 'dist-server',
    emptyOutDir: true,
    target: 'node22',
    ssr: 'server/src/bundleEntry.ts',
    rollupOptions: {
      output: {
        entryFileNames: 'leaderboardApi.mjs',
        format: 'es',
      },
    },
  },
});
