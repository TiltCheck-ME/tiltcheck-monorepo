// Copyright (c) 2026 Jamie Vargas. All rights reserved.
/**
 * Builds the TiltCheck bookmark (bookmarklet).
 *
 *   node scripts/build-bookmark.mjs            write the built files
 *   node scripts/build-bookmark.mjs --check    fail if the committed copy is stale
 *
 * Outputs:
 *   scripts/pages-assets/bookmark/tiltcheck-bookmark.min.js   (repo root; the Pages build reads this)
 *   apps/chrome-extension/dist-bookmark/tiltcheck-bookmark.txt  the javascript: URL, ready to paste
 */
import * as esbuild from 'esbuild';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(extRoot, '../..');

export const HEADER = '// Copyright (c) 2026 Jamie Vargas. All rights reserved.';
export const PAGES_COPY = path.join(repoRoot, 'scripts/pages-assets/bookmark/tiltcheck-bookmark.min.js');
export const URL_COPY = path.join(extRoot, 'dist-bookmark/tiltcheck-bookmark.txt');
/** Mobile Chrome copes with long bookmark URLs, but past this the paste gets painful. */
export const SIZE_BUDGET_BYTES = 60 * 1024;

/** Squeeze runs of whitespace inside the CSS template strings. Only touches `...` literals. */
function squeezeCss(code) {
  return code.replace(/`([^`$\\]*)`/g, (whole, body) =>
    /[{};]/.test(body) && /\n/.test(body) ? '`' + body.replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim() + '`' : whole,
  );
}

export async function bundle() {
  const result = await esbuild.build({
    entryPoints: [path.join(extRoot, 'src/bookmark/entry.ts')],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: ['chrome100', 'safari15'],
    minify: true,
    legalComments: 'none',
    charset: 'ascii',
    treeShaking: true,
    logLevel: 'silent',
  });
  const code = squeezeCss(result.outputFiles[0].text).trim().replace(/;$/, '');
  if (/\bchrome\.(storage|runtime)\b/.test(code)) {
    throw new Error('Bookmark bundle pulled in extension-only chrome.* code. Check imports.');
  }
  return code;
}

/** javascript: URL. Escapes only what a URL bar would eat: %, #, line breaks and tabs. */
export function toBookmarkletUrl(code) {
  const body = code.replace(/[%#\r\n\t]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
  return `javascript:${body};void 0`;
}

export function pagesFile(code) {
  return `${HEADER}\n${code}\n`;
}

async function main() {
  const check = process.argv.includes('--check');
  const code = await bundle();
  const file = pagesFile(code);
  const url = toBookmarkletUrl(code);
  const bytes = Buffer.byteLength(url, 'utf8');

  if (check) {
    const committed = await fs.readFile(PAGES_COPY, 'utf8').catch(() => '');
    if (committed !== file) {
      console.error('Bookmark is stale. Run: pnpm --filter @tiltcheck/chrome-extension build:bookmark');
      process.exit(1);
    }
    console.log(`Bookmark is current (${bytes} bytes).`);
    return;
  }

  await fs.mkdir(path.dirname(PAGES_COPY), { recursive: true });
  await fs.mkdir(path.dirname(URL_COPY), { recursive: true });
  await fs.writeFile(PAGES_COPY, file);
  await fs.writeFile(URL_COPY, url);
  console.log(`Bookmark built: ${bytes} bytes as a javascript: URL (budget ${SIZE_BUDGET_BYTES}).`);
  if (bytes > SIZE_BUDGET_BYTES) {
    console.error('Over the mobile size budget.');
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
