// © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-11-30

export type PublicRouteDecision =
  | { action: 'next' }
  | { action: 'redirect'; status: 307; destination: '/' };

const STAY_EXACT = new Set([
  '/',
  '/privacy',
  '/terms',
  '/legal',
  '/login',
  '/dashboard',
  '/touch-grass',
  '/nudges',
  '/autovault',
  '/sitemap.xml',
  '/robots.txt',
  '/extension',
  '/bonuses',
  '/microgrant',
  '/blog',
  '/nuts',
  '/stake',
  '/ask',
  '/site-map',
  '/legal/limit',
]);

/** Prefixes for nested public routes (tools, docs, operators, the arena proxy). */
const STAY_PREFIXES = [
  '/cooldown',
  '/intel',
  '/blog',
  '/casinos',
  '/touch-grass',
  '/nudges',
  '/tools',
  '/docs',
  '/operators',
  '/arena',
];

export function normalizePublicPath(pathname: string): string {
  const withoutSuffix = pathname.split('?')[0]?.split('#')[0] ?? '/';
  if (withoutSuffix === '/') return '/';
  const trimmed = withoutSuffix.endsWith('/') ? withoutSuffix.slice(0, -1) : withoutSuffix;
  return trimmed.length > 0 ? trimmed : '/';
}

function hasFileExtension(pathname: string): boolean {
  const last = pathname.split('/').pop() ?? '';
  return last.includes('.');
}

function matchesPublicPrefix(path: string): boolean {
  return STAY_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

export function decidePublicRoute(pathname: string): PublicRouteDecision {
  const path = normalizePublicPath(pathname);
  if (STAY_EXACT.has(path)) return { action: 'next' };
  if (matchesPublicPrefix(path)) return { action: 'next' };
  if (path === '/api' || path.startsWith('/api/')) return { action: 'next' };
  if (path === '/ask/v' || path.startsWith('/ask/v/')) return { action: 'next' };
  if (path === '/downloads' || path.startsWith('/downloads/')) return { action: 'next' };
  if (path === '/_next' || path.startsWith('/_next/')) return { action: 'next' };
  if (hasFileExtension(path)) return { action: 'next' };
  return { action: 'redirect', status: 307, destination: '/' };
}
