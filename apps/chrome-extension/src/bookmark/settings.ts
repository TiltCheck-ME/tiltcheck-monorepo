// Copyright (c) 2026 Jamie Vargas. All rights reserved.
/**
 * Bookmark settings. Kept in the casino tab's own localStorage, one key, one flat object.
 *
 * Why not the dashboard settings: the extension's settings sync calls the CollectClock
 * worker with a Bearer session that lives on tiltcheck.me. A bookmark runs as stake.com /
 * stake.us, so it can't read that session, and the worker only answers CORS for
 * https://tiltcheck-me.github.io. So the bookmark keeps its own copy, per casino origin.
 *
 * Field names and defaults follow the dashboard's PlayerSettings shape (branch
 * extension-settings-dashboard, player-settings.ts) so a later sync can map 1:1.
 */

import type { GameCategory } from '../exclusion-taxonomy.js';

export const BOOKMARK_SETTINGS_KEY = 'tiltcheck_bookmark_settings';

export interface BookmarkSettings {
  clickCheck: boolean;
  nudges: boolean;
  sneakyBet: boolean;
  sneakyBetThreshold: number;
  keepTheWin: boolean;
  winSkim: boolean;
  winSkimPercent: number;
  winSkimMinProfit: number;
  nopeList: boolean;
  nopeGames: string[];
  nopeCategories: GameCategory[];
}

export const DEFAULT_BOOKMARK_SETTINGS: Readonly<BookmarkSettings> = Object.freeze({
  clickCheck: true,
  nudges: true,
  sneakyBet: true,
  sneakyBetThreshold: 0.5,
  keepTheWin: true,
  winSkim: true,
  winSkimPercent: 50,
  winSkimMinProfit: 50,
  nopeList: false,
  nopeGames: [],
  nopeCategories: [],
});

const CATEGORIES: readonly GameCategory[] = ['chicken_mines', 'bonus_buy', 'live_dealer', 'slots', 'crash', 'table_games'];

export const CATEGORY_NAMES: Readonly<Record<GameCategory, string>> = {
  chicken_mines: 'Chicken / Mines',
  bonus_buy: 'Bonus buys',
  live_dealer: 'Live dealer',
  slots: 'Slots',
  crash: 'Crash',
  table_games: 'Table games',
};

export const ALL_CATEGORIES = CATEGORIES;

function num(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

/** Trim, lowercase, drop junk and dupes. Titles shorter than 2 chars match everything, so they go. */
export function cleanGameList(v: unknown): string[] {
  const raw = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,\n]/) : [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const s = item.trim().toLowerCase().slice(0, 60);
    if (s.length >= 2 && !out.includes(s)) out.push(s);
    if (out.length >= 50) break;
  }
  return out;
}

export function sanitizeSettings(raw: unknown): BookmarkSettings {
  const d = DEFAULT_BOOKMARK_SETTINGS;
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    clickCheck: bool(r.clickCheck, d.clickCheck),
    nudges: bool(r.nudges, d.nudges),
    sneakyBet: bool(r.sneakyBet, d.sneakyBet),
    sneakyBetThreshold: num(r.sneakyBetThreshold, 0.01, 100_000, d.sneakyBetThreshold),
    keepTheWin: bool(r.keepTheWin, d.keepTheWin),
    winSkim: bool(r.winSkim, d.winSkim),
    winSkimPercent: Math.round(num(r.winSkimPercent, 1, 100, d.winSkimPercent)),
    winSkimMinProfit: num(r.winSkimMinProfit, 0, 1_000_000, d.winSkimMinProfit),
    nopeList: bool(r.nopeList, d.nopeList),
    nopeGames: cleanGameList(r.nopeGames),
    nopeCategories: Array.isArray(r.nopeCategories)
      ? CATEGORIES.filter((c) => (r.nopeCategories as unknown[]).includes(c))
      : [],
  };
}

export function loadSettings(storage: Storage | null = safeStorage()): BookmarkSettings {
  if (!storage) return sanitizeSettings(null);
  try {
    const raw = storage.getItem(BOOKMARK_SETTINGS_KEY);
    return sanitizeSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return sanitizeSettings(null);
  }
}

export function saveSettings(s: BookmarkSettings, storage: Storage | null = safeStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(BOOKMARK_SETTINGS_KEY, JSON.stringify(sanitizeSettings(s)));
    return true;
  } catch {
    return false;
  }
}

function safeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
