import { defineConfig } from 'vite';

const APP_VERSION = '1.11.2';
const BUILD_TAG = '1.11.2.20261221';

export default defineConfig({
  base: '/',
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __BUILD_TAG__: JSON.stringify(BUILD_TAG),
  },
  plugins: [
    {
      name: 'append-version-query',
      transformIndexHtml(html) {
        return html
          .replace(/(<script\b[^>]*\bsrc=")(\/assets\/[^"]+\.js)(")/g, `$1$2?v=${BUILD_TAG}$3`)
          .replace(/(<link\b[^>]*\bhref=")(\/assets\/[^"]+\.css)(")/g, `$1$2?v=${BUILD_TAG}$3`);
      },
    },
  ],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    minify: 'esbuild',
    rollupOptions: {
      output: {
        entryFileNames: `assets/[name]-v${APP_VERSION}-[hash].js`,
        chunkFileNames: `assets/[name]-v${APP_VERSION}-[hash].js`,
        assetFileNames: `assets/[name]-v${APP_VERSION}-[hash][extname]`,
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    fs: {
      strict: false,
    },
  },
});
