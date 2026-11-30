// © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-11-30

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = path.dirname(fileURLToPath(import.meta.url));
const page = readFileSync(path.join(dir, 'page.tsx'), 'utf8');

describe('touch-grass cards page source', () => {
  it('explains Degens Against Decency and skips cash and crisis rails', () => {
    expect(page).toContain('Degens Against Decency');
    expect(page).toContain('/arena');
    expect(page).toContain('/touch-grass/dad');
    expect(page).toContain('DISCORD_INVITE_URL');
    expect(page).toContain('BrandTagline');
    expect(page).not.toContain('jackpot');
    expect(page).not.toContain('treasury');
    expect(page).not.toContain('1-800-GAMBLER');
    expect(page).not.toMatch(/WebSocket|socket\.io/i);
    const withoutLegalMarks = page.replaceAll('©', '').replaceAll('™', '');
    expect(withoutLegalMarks).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
