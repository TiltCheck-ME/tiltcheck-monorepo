// Copyright (c) 2026 Jamie Vargas. All rights reserved.
/**
 * /bookmark/ install page and the dashboard link to it.
 * Builds the Pages site into a temp folder and reads the output with jsdom.
 * Needs @tiltcheck/intel-tools built (the Pages job builds it first); skips with a note otherwise.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = process.cwd();
const intelBuilt = existsSync(path.join(root, 'packages/intel-tools/dist/index.js'));
let out = '';

beforeAll(() => {
  if (!intelBuilt) return;
  out = mkdtempSync(path.join(tmpdir(), 'tc-pages-'));
  execFileSync('node', ['scripts/convert-markdown.js', 'docs/tiltcheck', path.join(out, 'docs')], { cwd: root, stdio: 'pipe' });
}, 60_000);

afterAll(() => {
  if (out) rmSync(out, { recursive: true, force: true });
});

const page = (rel: string) => new JSDOM(readFileSync(path.join(out, rel), 'utf8')).window.document;

describe.skipIf(!intelBuilt)('TiltCheck bookmark page', () => {
  it('has a draggable bookmarklet, a Copy code button and the same code in the textarea', () => {
    const doc = page('bookmark/index.html');
    const drag = doc.getElementById('bm-drag') as HTMLAnchorElement;
    expect(drag.getAttribute('draggable')).toBe('true');
    const href = drag.getAttribute('href')!;
    expect(href.startsWith('javascript:')).toBe(true);
    expect(href).not.toMatch(/[#\n]/);
    expect(doc.getElementById('bm-copy')!.textContent).toBe('Copy code');
    expect((doc.getElementById('bm-code') as HTMLTextAreaElement).value).toBe(href);

    const committed = readFileSync(path.join(root, 'scripts/pages-assets/bookmark/tiltcheck-bookmark.min.js'), 'utf8');
    expect(committed.startsWith('// Copyright (c) 2026 Jamie Vargas. All rights reserved.\n')).toBe(true);
    expect(decodeURIComponent(href.slice('javascript:'.length)).replace(/;void 0$/, '')).toBe(committed.replace(/^[^\n]*\n/, '').trim());
  });

  it('walks phones through three steps with screenshot placeholders', () => {
    const doc = page('bookmark/index.html');
    const steps = doc.querySelectorAll('.bm-steps > li');
    expect(steps).toHaveLength(3);
    expect(steps[0].textContent).toMatch(/Save any bookmark/);
    expect(steps[1].textContent).toMatch(/paste/i);
    expect(steps[2].textContent).toMatch(/type TiltCheck/);
    expect(doc.querySelectorAll('.bm-shot[data-screenshot]').length).toBeGreaterThanOrEqual(4);
  });

  it('keeps banned words and emojis off the page', () => {
    const main = page('bookmark/index.html').querySelector('main')!;
    main.querySelectorAll('script, textarea').forEach((n) => n.remove()); // code, not copy
    const text = main.textContent!;
    expect(text).not.toMatch(/\b(shield|guard|armory|protocol|HUD|DOM|velocity|router|savior|protection)\b/i);
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('is linked from the dashboard "No extension yet?" line and the sitemap', () => {
    const note = Array.from(page('dashboard/index.html').querySelectorAll('.dash-note')).find((p) =>
      p.textContent!.startsWith('No extension yet?'),
    )!;
    expect(note.querySelector('a[href="../bookmark/"]')).not.toBeNull();
    expect(readFileSync(path.join(out, 'sitemap.xml'), 'utf8')).toContain('/bookmark/');
  });
});
