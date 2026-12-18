import { build } from 'esbuild';
import { resolve } from 'node:path';
import type { PluginOption } from 'vite';

/**
 * MAIN-world content scripts are classic scripts. A static import is a syntax
 * error, so the script never runs. Bundle each entry to one IIFE.
 */
const MAIN_WORLD_ENTRIES = [
  {
    chunk: 'src/pages/injectedMain/index.js',
    entry: resolve('src/pages/content/injectedMain/index.ts'),
  },
  {
    chunk: 'src/pages/av01Wss/index.js',
    entry: resolve('src/pages/content/av01Wss/bridge.ts'),
  },
];

/** Replace a Vite content-script chunk with a classic IIFE of its TypeScript entry. */
async function bundleClassicScript(entry: string): Promise<string> {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'chrome109',
    minify: true,
    write: false,
    alias: {
      '@src': resolve('src'),
    },
  });
  return result.outputFiles[0].text;
}

/** Bundle the MAIN-world manifest entries as classic scripts, without shared ESM imports. */
export default function bundleMainWorldScript(): PluginOption {
  return {
    name: 'bundle-main-world-script',
    async generateBundle(_options, bundle) {
      for (const item of MAIN_WORLD_ENTRIES) {
        const entry = bundle[item.chunk];
        if (!entry || entry.type !== 'chunk') continue;
        entry.code = await bundleClassicScript(item.entry);
        entry.imports = [];
        entry.dynamicImports = [];
        entry.exports = [];
      }
      // Pull Vite's shared preload helper into the classic content-script entry.
      // Once two entries share it, Rolldown emits a static import, which content scripts cannot parse.
      const contentEntry = bundle['src/pages/contentInjected/index.js'];
      if (contentEntry?.type === 'chunk') {
        const match = contentEntry.code.match(/import\{(\w+) as (\w+)\}from["']([^"']*preload-helper[^"']*)["'];/);
        const helperFile = match?.[3].split('/').pop();
        const helper = Object.values(bundle).find(
          item => item.type === 'chunk' && !!helperFile && item.fileName.endsWith(helperFile),
        );
        const exportMatch =
          helper?.type === 'chunk' && match
            ? helper.code.match(new RegExp(`export\\{(\\w+) as ${match[1]}\\};?$`))
            : null;
        if (match && helper?.type === 'chunk' && exportMatch) {
          const helperCode = helper.code
            .replace(/export\{[^}]+\};?$/, '')
            .replace(/\bimport\.meta\.resolve\b/g, 'undefined')
            .replace(/\bimport\.meta\.url\b/g, '(document.currentScript&&document.currentScript.src||location.href)');
          const rest = contentEntry.code.slice(match[0].length).replace(new RegExp(`^${match[2]}\\b`), exportMatch[1]);
          contentEntry.code = `${helperCode}\n${rest}`;
          contentEntry.imports = [];
        }
      }
    },
  };
}
