import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** Libraries in files of their own. React comes first, so the start page does not load the 3D or chart library to get it. */
const CHUNKS: [string, RegExp][] = [
  ['react', /commonjsHelpers|vite\/preload-helper|node_modules\/(react|react-dom|scheduler|zustand|use-sync-external-store)\//],
  ['three', /node_modules\/(three|three-stdlib|@react-three\/(fiber|drei))\//],
  ['charts', /node_modules\/recharts\//],
  ['pdf', /node_modules\/(jspdf|jspdf-autotable)\//],
];

export default defineConfig({
  plugins: [react()],
  // Relative asset paths so the built app runs from any folder or hosting sub-path.
  base: './',
  server: { port: 5183, strictPort: true },
  build: {
    chunkSizeWarningLimit: 2500,
    // Fonts stay files of their own: some hosts block fonts written into the style sheet.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
    rollupOptions: {
      output: {
        manualChunks: (id) => CHUNKS.find(([, files]) => files.test(id.replace(/\\/g, '/')))?.[0],
      },
    },
  },
});
