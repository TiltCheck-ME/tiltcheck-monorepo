/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-17 */

import {
  GAME_EXCLUSION_CATEGORIES,
  GAME_EXCLUSION_CATEGORY_LABELS,
  type GameCategory,
} from '@tiltcheck/types';

export { GAME_EXCLUSION_CATEGORIES, GAME_EXCLUSION_CATEGORY_LABELS };
export type { GameCategory };

/**
 * Keywords matched against URL, iframe src, and a single lobby tile. User config picks the category.
 * Matching is token-based (see tokenMatch): "mines" hits /casino/games/mines and "Mines Ultra",
 * never "determines". Multi-word keywords use hyphens and must appear as consecutive tokens.
 */
export const CATEGORY_KEYWORDS: Record<GameCategory, string[]> = {
  chicken_mines: ['chicken', 'mines', 'minefield', 'chicken-road', 'chickenroad'],
  bonus_buy: ['bonus-buy', 'bonusbuy', 'feature-buy', 'featurebuy'],
  live_dealer: ['live-dealer', 'live-casino', 'livecasino'],
  slots: ['slot', 'slots'],
  crash: ['crash', 'aviator', 'jetx', 'spaceman'],
  table_games: ['blackjack', 'roulette', 'baccarat', 'poker', 'table-games', 'table-game'],
};

export type ExclusionHit = {
  kind: 'slug' | 'category';
  value: string;
};

/** Lowercase, collapse every non-alphanumeric run to "-", pad with "-" so token edges are explicit. */
function toTokenString(value: string): string {
  const body = value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return body ? `-${body}-` : '';
}

/** True when `needle` appears in `tokenHaystack` as whole token(s), not as part of a longer word. */
export function tokenMatch(tokenHaystack: string, needle: string): boolean {
  const n = toTokenString(needle);
  if (!n || !tokenHaystack) return false;
  return tokenHaystack.includes(n);
}

export function matchExclusion(
  haystack: string,
  slugs: readonly string[],
  categories: readonly GameCategory[],
): ExclusionHit | null {
  const tokens = toTokenString(haystack);
  if (!tokens) return null;

  for (const category of categories) {
    const keywords = CATEGORY_KEYWORDS[category] ?? [];
    if (keywords.some((keyword) => tokenMatch(tokens, keyword))) {
      return { kind: 'category', value: category };
    }
  }

  for (const slug of slugs) {
    const needle = slug.trim().toLowerCase();
    if (needle.length >= 2 && tokenMatch(tokens, needle)) {
      return { kind: 'slug', value: slug };
    }
  }

  return null;
}

export function haystackFromLocation(loc: { pathname: string; search: string; href?: string }): string {
  // Path + query only. The host never names a game and only adds noise.
  return `${loc.pathname} ${loc.search}`.toLowerCase();
}

/** Elements that can be one game tile. Order of preference is handled by resolveGameTile. */
const TILE_SELECTOR =
  'a[href], button, [role="button"], [data-game-id], [data-game-name], [data-game], article, li';
const GAME_REF_SELECTOR = 'a[href], [data-game-id], [data-game-name], [data-game]';

function gameRefKey(el: Element): string | null {
  const id = el.getAttribute('data-game-id') ?? el.getAttribute('data-game') ?? el.getAttribute('data-game-name');
  if (id) return `game:${id.trim().toLowerCase()}`;
  const href = el.getAttribute('href');
  if (href && !href.startsWith('#') && !href.startsWith('javascript:')) {
    // Same game linked twice in one tile (image link + name link, ?tab=info) still counts as one game.
    let path = href.trim().toLowerCase();
    try {
      path = new URL(path, 'https://placeholder.invalid').pathname.replace(/\/+$/, '');
    } catch {
      // keep raw href
    }
    return `href:${path}`;
  }
  return null;
}

const DATA_REF_SELECTOR = '[data-game-id], [data-game-name], [data-game]';

/** Distinct games among the outermost refs under `node` (a link with a data-game child counts once). */
function countOutermostRefs(node: Element, selector: string): number {
  const keys = new Set<string>();
  for (const child of node.querySelectorAll(selector)) {
    const outer = child.parentElement?.closest(selector);
    if (outer && node.contains(outer) && outer !== node) continue;
    const key = gameRefKey(child);
    if (key) keys.add(key);
    if (keys.size > 1) break;
  }
  return keys.size;
}

/** Number of distinct games an element holds (itself included). Rows and carousels hold more than one. */
export function countGameRefs(node: Element): number {
  if (node.matches('a[href]')) return 1; // links cannot nest, so a link is one destination
  if (node.matches(DATA_REF_SELECTOR)) {
    return Math.max(1, countOutermostRefs(node, DATA_REF_SELECTOR));
  }
  return countOutermostRefs(node, GAME_REF_SELECTOR);
}

/**
 * The single game tile an element belongs to, or null when the nearest candidate is a row,
 * carousel, or section holding several games. A container is never treated as one game.
 */
export function resolveGameTile(el: Element): Element | null {
  const candidate = el.closest(TILE_SELECTOR) ?? el;
  if (countGameRefs(candidate) > 1) return null;
  return candidate;
}

function slugFromHref(href: string | null): string | null {
  if (!href) return null;
  try {
    const url = new URL(href, 'https://placeholder.invalid');
    return `${url.pathname} ${url.search}`;
  } catch {
    return href;
  }
}

/**
 * Text describing one tile. Prefers href path and data attributes; falls back to visible text
 * and image alt only when the tile carries no link or game id. Returns '' for containers.
 */
export function haystackFromElement(el: Element): string {
  const tile = resolveGameTile(el);
  if (!tile) return '';

  const link = tile.matches('a[href]') ? tile : tile.querySelector('a[href]');
  const dataNode = tile.matches('[data-game-id], [data-game-name], [data-game]')
    ? tile
    : tile.querySelector('[data-game-id], [data-game-name], [data-game]');

  const structured = [
    slugFromHref(link?.getAttribute('href') ?? null),
    tile.getAttribute('src'),
    dataNode?.getAttribute('data-game-id'),
    dataNode?.getAttribute('data-game-name'),
    dataNode?.getAttribute('data-game'),
  ].filter((v): v is string => Boolean(v && v.trim()));

  if (structured.length > 0) {
    // A single tile's own label (alt / aria-label / title) names this game only, so it is safe to add.
    const labels = [
      tile.getAttribute('aria-label'),
      tile.getAttribute('title'),
      ...[...tile.querySelectorAll('img[alt]')].map((img) => img.getAttribute('alt')),
    ].filter((v): v is string => Boolean(v && v.trim()));
    return [...structured, ...labels].join(' ').toLowerCase();
  }

  const loose = [
    tile.getAttribute('data-testid'),
    tile.getAttribute('aria-label'),
    tile.getAttribute('title'),
    ...[...tile.querySelectorAll('img[alt]')].map((img) => img.getAttribute('alt')),
    tile.textContent,
  ].filter((v): v is string => Boolean(v && v.trim()));
  return loose.join(' ').toLowerCase();
}
