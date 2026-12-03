import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build`   → dist/        (the website to upload to opencleave.com)
// `npm run preview:file` → preview/opencleave.html (one self-contained file that opens with a double-click)
export default defineConfig(({ mode }) => mode === 'single'
  ? { plugins: [viteSingleFile()], build: { outDir: 'preview', target: 'es2020', assetsInlineLimit: 100000000 } }
  : { build: { target: 'es2020', chunkSizeWarningLimit: 900, assetsDir: '.' } });
