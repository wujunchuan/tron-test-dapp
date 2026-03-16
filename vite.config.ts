import react from '@vitejs/plugin-react-swc';
import { type UserConfig, defineConfig } from 'vite';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

// https://vite.dev/config/
// biome-ignore lint/style/noDefaultExport: <explanation>
export default defineConfig({
  // `VITE_BASE_PATH` allows easy deploy to sub-path hosts like GitHub Pages.
  base: process.env.VITE_BASE_PATH || '/',
  build: {
    outDir: 'dist',
  },
  plugins: [
    react(),
    nodePolyfills({
      include: ['buffer'],
      globals: {
        Buffer: true,
      },
    }),
  ],
  test: {
    // 👋 add the line below to add jsdom to vite
    environment: 'jsdom',
  },
} as UserConfig);
