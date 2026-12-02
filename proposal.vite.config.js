import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

// Isolated build entry for proposal.html; the regular app config and dist output
// remain untouched. Build with: npx vite build --config proposal.vite.config.js
export default defineConfig({
  root: projectRoot,
  base: '/',
  publicDir: 'public',
  build: {
    outDir: 'dist-proposal',
    emptyOutDir: true,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      input: `${projectRoot}/proposal.html`,
      output: { manualChunks: { three: ['three'] } },
    },
  },
});
