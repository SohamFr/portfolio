import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { feeds } from './server/feeds.mjs';
import { defineConfig } from 'vite';

// Only the four trimmed recordings and their timing catalog are tracked.
// Verify the clips before pairing them with their charts.
const recordRoot = new URL("./offline/records/", import.meta.url);
const catalog = new URL("catalog.json", recordRoot);
const records = existsSync(catalog) ? JSON.parse(readFileSync(catalog, "utf8")) : null;
const ids = records ? ["original","roof","metro","sunday"] : [];
for (const id of ids) {
  const sum = createHash("sha256").update(readFileSync(new URL(id + ".flac", recordRoot))).digest("hex");
  if (records[id]?.sha256 !== sum) throw Error("Wrong recording for " + id);
}

// The checkout opens directly from disk. Vite substitutes the editable entry
// when serving the page and refreshes the offline assets on production builds.
export default defineConfig({
  base: './',
  define: { __SIDE_B_RECORDS__: JSON.stringify(records) },
  build: {
    copyPublicDir: false,
    modulePreload: false,
    cssCodeSplit: false,
    assetsInlineLimit: 64 * 1024,
    rollupOptions: {
      output: { format: 'iife', inlineDynamicImports: true },
    },
  },
  plugins: [{
    name: 'direct-file-preview',
    configureServer(server) { server.middlewares.use(feeds()); },
    configurePreviewServer(server) {
      if (server.config.build.outDir === 'dist') server.middlewares.use(feeds());
    },
    // Keep unused artwork and unrelated local files out of the shipped site.
    async generateBundle() {
      for (const id of ids) {
        const source = await readFile(new URL(id + ".flac", recordRoot));
        this.emitFile({type:"asset", fileName:"offline/records/" + id + ".flac", source});
      }
      const files = ['soham-cutout.png', 'Soham-Poddar-Resume.pdf', 'privacy.html',
        'licenses/Baskervville-OFL.txt', 'licenses/Work-Sans-OFL.txt',
        'licenses/Lenis-MIT.txt', 'licenses/three-MIT.txt'];
      for (const fileName of files) {
        const source = await readFile(new URL('./public/' + fileName, import.meta.url));
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html
          .replace('<link rel="stylesheet" href="./offline/portfolio.css" />', '')
          .replace('<script defer src="./offline/portfolio.js"></script>', '<script type="module" src="/src/main.js"></script>')
          .replaceAll('./public/', './');
      },
    },
    async writeBundle(_options, bundle) {
      const outputs = Object.values(bundle);
      const script = outputs.find(file => file.type === 'chunk' && file.isEntry);
      const css = outputs.find(file => file.type === 'asset' && file.fileName.endsWith('.css'));
      if (!script || !css) throw new Error('The offline preview requires both JavaScript and CSS.');
      const directory = new URL('./offline/', import.meta.url);
      for (const id of ids) {
        const clip = await readFile(new URL(id + ".flac", recordRoot));
        await writeFile(new URL(id + ".js", recordRoot),
          'document.currentScript.dataset.clip="' + clip.toString("base64") + '";');
      }
      // Browsers can open a neighbouring file while ignoring its download
      // attribute. A data URL also downloads when the page has a file origin.
      const resumeName = 'Soham-Poddar-Resume.pdf';
      const pdf = await readFile(new URL('./public/' + resumeName, import.meta.url));
      const downloadSetup = `
if (location.protocol === 'file:') {
  document.querySelectorAll('a[download][href="./public/${resumeName}"]').forEach(link => {
    link.download = '${resumeName}';
    link.href = 'data:application/pdf;base64,${pdf.toString('base64')}';
  });
}`;
      await mkdir(directory, { recursive: true });
      await Promise.all([
        writeFile(new URL('portfolio.js', directory), script.code + downloadSetup),
        writeFile(new URL('portfolio.css', directory), css.source),
      ]);
    },
  }],
});
