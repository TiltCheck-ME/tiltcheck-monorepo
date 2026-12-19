// Copyright (c) 2026 Jamie Vargas. All rights reserved.
/**
 * @vitest-environment node
 *
 * The built bookmarklet itself. Node environment: esbuild refuses to run under jsdom.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { COPY } from '../../src/bookmark/app.js';
// @ts-expect-error plain .mjs build script
import { bundle, pagesFile, PAGES_COPY, SIZE_BUDGET_BYTES, toBookmarkletUrl } from '../../scripts/build-bookmark.mjs';

describe('built bookmarklet', () => {
  it('fits the mobile budget, escapes URL-hostile characters, and matches the committed copy', async () => {
    const code: string = await bundle();
    const url: string = toBookmarkletUrl(code);
    expect(url.startsWith('javascript:')).toBe(true);
    expect(Buffer.byteLength(url)).toBeLessThan(SIZE_BUDGET_BYTES);
    expect(url.slice('javascript:'.length)).not.toMatch(/[#\n\r\t]/);
    expect(decodeURIComponent(url.slice('javascript:'.length).replace(/;void 0$/, ''))).toBe(code);
    expect(readFileSync(PAGES_COPY, 'utf8')).toBe(pagesFile(code));
    expect(code).not.toMatch(/\bchrome\.(storage|runtime)\b/);
  }, 30_000);

  it('keeps banned words out of everything a player reads', () => {
    const src = ['app.ts', 'settings.ts'].map((f) =>
      readFileSync(path.resolve(__dirname, '../../src/bookmark', f), 'utf8').replace(/^import .*$/gm, ''),
    );
    const copy = JSON.stringify(COPY) + src.join('\n').match(/'[^'\n]*'/g)!.join(' ');
    expect(copy).not.toMatch(/\b(shield|guard|armory|protocol|HUD|DOM|velocity|router|savior|protection)\b/i);
  });
});
