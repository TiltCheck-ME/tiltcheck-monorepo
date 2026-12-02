// © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-11-30
import { describe, expect, it } from 'vitest';
import { decidePublicRoute } from './public-route-gate';

describe('decidePublicRoute', () => {
  it('keeps launch pages, live marketing routes, and the zip', () => {
    for (const path of [
      '/',
      '/privacy',
      '/terms',
      '/legal',
      '/login',
      '/dashboard',
      '/touch-grass',
      '/touch-grass/trivia',
      '/touch-grass/dad',
      '/touch-grass/trivia/',
      '/nudges',
      '/autovault',
      '/extension',
      '/bonuses',
      '/cooldown',
      '/cooldown/casino-demo',
      '/intel/rtp',
      '/blog',
      '/blog/hello',
      '/microgrant',
      '/casinos',
      '/casinos/stake',
      '/sitemap.xml',
      '/robots.txt',
      '/downloads/tiltcheck-extension.zip',
      '/tools',
      '/tools/auto-vault',
      '/tools/degens-arena',
      '/tools/verify',
      '/docs',
      '/docs/start',
      '/operators',
      '/operators/instant-redeem',
      '/ask',
      '/site-map',
      '/legal/limit',
      '/arena',
      '/arena/game/table',
      '/tools/auto-vault/android',
      '/tools/auto-vault/share',
      '/nuts',
      '/stake',
    ]) {
      expect(decidePublicRoute(path)).toEqual({ action: 'next' });
    }
  });

  it('keeps api, next assets, intel share tokens, and files with an extension', () => {
    for (const path of ['/api/funnel', '/_next/static/chunk.js', '/ask/v/abc', '/icon.png']) {
      expect(decidePublicRoute(path)).toEqual({ action: 'next' });
    }
  });

  it('sends unknown marketing paths home with a temporary redirect', () => {
    for (const path of ['/operators-old', '/docs-draft', '/ask/nope', '/legal/nope']) {
      expect(decidePublicRoute(path)).toEqual({ action: 'redirect', status: 307, destination: '/' });
    }
  });

  it('ignores a trailing slash and does not treat /legal/limit as /legal', () => {
    expect(decidePublicRoute('/privacy/')).toEqual({ action: 'next' });
    expect(decidePublicRoute('/legal/limit/')).toEqual({ action: 'next' });
    expect(decidePublicRoute('/legal')).toEqual({ action: 'next' });
  });
});
