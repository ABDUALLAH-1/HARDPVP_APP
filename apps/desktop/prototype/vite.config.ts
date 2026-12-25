import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Everything goes into one page, so the result can be shared as a single link.
export default defineConfig({
  root: import.meta.dirname,
  base: './',
  plugins: [
    react(),
    {
      name: 'one-page',
      enforce: 'post',
      generateBundle(_, bundle) {
        const page = bundle['index.html'];
        if (page?.type !== 'asset') return;
        let html = String(page.source);
        for (const [name, file] of Object.entries(bundle)) {
          if (name === 'index.html') continue;
          const text = file.type === 'chunk' ? file.code : String(file.source);
          html = name.endsWith('.css')
            ? html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${text}</style>`)
            : html.replace(/<script type="module"[^>]*><\/script>/, '').replace('</body>', () => `<script type="module">${text.replaceAll('</script', '<\\/script')}</script></body>`);
          delete bundle[name];
        }
        page.source = html;
      },
    },
  ],
  build: { target: 'es2022', assetsInlineLimit: 10_000_000, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 5000 },
  server: { port: 5180 },
});
