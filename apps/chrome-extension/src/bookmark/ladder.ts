// Copyright (c) 2026 Jamie Vargas. All rights reserved.
// Copied verbatim from draft PR #782 (fix/ext-rapid-click-ladder: src/rapid-click-ladder.ts) so the bookmark
// ships without waiting on that merge. Once #782 lands, import '../rapid-click-ladder.js' and delete this file.
/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-17 */
/**
 * rapid-click-ladder.ts
 * ClickCheck mash detection with an escalation ladder:
 *   strike 1 -> small nudge, strike 2 -> louder nudge, strike N -> Touch Grass.
 *
 * What counts:
 *   - Bet-size controls (amount input, +/-, half, 2x, max, min, Manual/Auto tabs,
 *     autobet settings, difficulty pickers) never count.
 *   - Click-heavy originals (Chicken, Mines, Keno, towers, Pump, HiLo, Blackjack,
 *     Video Poker) count ROUNDS: only the Bet/Play/Deal click that starts a round.
 *     Steps, tiles, Go, Hit/Stand and Cashout clicks never count.
 *   - Everything else counts bet/spin/play clicks only. Random site buttons do not count.
 *
 * Non-custodial: client-side click timing only, no balances or funds touched.
 */

import { findSpinControl } from '../spin-pace-lock.js';

// ---------------------------------------------------------------------------
// Thresholds. Before Dec 2026 any button click counted, and 5 clicks inside
// 1.5s went straight to a 2-minute lock with no warning. Two rounds of Chicken
// (Bet + several Go clicks + Cashout, or a few 2x clicks to size the bet) tripped it.
// ---------------------------------------------------------------------------

/** Standard games: this many bet/spin clicks... */
export const STANDARD_BURST_COUNT = 6;
/** ...inside this window is one strike. 6 spins in 2s is mashing, not playing. */
export const STANDARD_BURST_WINDOW_MS = 2_000;

/** Click-heavy originals: this many round starts... */
export const ROUND_BURST_COUNT = 4;
/** ...inside this window is one strike (under ~2.7s per round, on average). */
export const ROUND_BURST_WINDOW_MS = 8_000;

/** After a strike, ignore clicks this long so one long mash is one strike, not three. */
export const STRIKE_COOLDOWN_MS = 5_000;

/** Strikes older than this fall off the ladder. */
export const LADDER_WINDOW_MS = 10 * 60_000;

/** Strikes that trigger the Touch Grass lock, per preset. The default never locks on strike 1 or 2. */
export const STRIKES_TO_LOCK_BY_PRESET: Readonly<Record<string, number>> = {
  casual: 4,
  bag_securer: 3, // default preset
  hard_lockdown: 2, // "Big swings. Need hard stops." -- nudge once, then lock
};
export const DEFAULT_STRIKES_TO_LOCK = 3;

/** Nudge on-screen times. */
export const SOFT_NUDGE_MS = 6_000;
export const STRONG_NUDGE_MS = 10_000;

export const SOFT_NUDGE_TEXT = 'Slow your clicks.';
export const STRONG_NUDGE_TEXT = 'Still mashing. Ease off.';
export const FINAL_NUDGE_TEXT = 'Still mashing. Next one is a Touch Grass.';

/** Stake-style original slugs that take several clicks per round. */
export const CLICK_HEAVY_GAME_SLUGS: readonly string[] = [
  'chicken',
  'mines',
  'keno',
  'dragon-tower',
  'tower',
  'towers',
  'pump',
  'hilo',
  'blackjack',
  'video-poker',
  'tome-of-life',
  'cross-the-road',
];

export function isClickHeavyGamePath(pathname: string): boolean {
  const parts = pathname.toLowerCase().split('/').filter(Boolean);
  return parts.some((part) => CLICK_HEAVY_GAME_SLUGS.includes(part));
}

const BET_SIZE_TEXT = /^([+\-\u2212]|\u00bd|1\/2|[x\u00d7]\s?2|2\s?[x\u00d7]|max|min|manual|auto|clear|reset|random|pick random|auto pick|clear table)$/i;
const BET_SIZE_ATTR =
  /(amount|stake-input|wager|half|double-bet|bet-double|bet-half|increase|decrease|plus|minus|\bmax\b|\bmin\b|max-bet|min-bet|autobet|auto-bet|auto-play|autoplay|settings|difficulty|risk|segments|rows|\btab\b)/i;
const CASHOUT_TEXT = /cash\s?out/i;
const ROUND_START_TEXT = /^(bet|play|start|deal|place bet)(\s+.*)?$/i;

function attrBlob(el: Element): string {
  return [
    el.getAttribute('data-test'),
    el.getAttribute('data-testid'),
    el.getAttribute('aria-label'),
    el.getAttribute('name'),
    el.getAttribute('id'),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

/** True for bet-size and setup controls that must never count as mashing. */
export function isBetSizeControl(target: Element): boolean {
  if (target.closest('input, select, textarea, label, [role="tab"], [role="slider"], [role="combobox"]')) {
    return true;
  }
  const control = target.closest<HTMLElement>('button, [role="button"]');
  if (!control) return false;
  const text = (control.textContent || '').replace(/\s+/g, ' ').trim();
  if (BET_SIZE_TEXT.test(text)) return true;
  if (BET_SIZE_ATTR.test(attrBlob(control))) return true;
  // Anything inside an autobet / bet-amount panel.
  if (control.closest('[data-test*="auto" i], [data-testid*="auto" i], [data-test*="amount" i], [data-testid*="amount" i]')) {
    return true;
  }
  return false;
}

export type ClickKind = 'ignore' | 'bet' | 'round';

export function classifyClick(target: Element, pathname: string = globalThis.location?.pathname ?? '/'): ClickKind {
  if (isBetSizeControl(target)) return 'ignore';
  const control = target.closest<HTMLElement>('button, [role="button"], input[type="button"], input[type="submit"]');
  const text = (control?.textContent || '').replace(/\s+/g, ' ').trim();
  if (CASHOUT_TEXT.test(text) || /cash-?out/i.test(control ? attrBlob(control) : '')) return 'ignore';

  const spin = findSpinControl(target);
  if (isClickHeavyGamePath(pathname)) {
    // Rounds only. Go / tile / Hit / Stand clicks are steps inside a round.
    if (!control) return 'ignore';
    const blob = attrBlob(control);
    if (ROUND_START_TEXT.test(text) || /\b(bet-button|play-button)\b/.test(blob)) return 'round';
    return 'ignore';
  }
  return spin ? 'bet' : 'ignore';
}

export type LadderOutcome =
  | { action: 'none' }
  | { action: 'nudge'; level: 'soft' | 'strong'; text: string; strikes: number }
  | { action: 'lock'; reason: string; strikes: number };

const COUNT_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

export function lockReasonFor(strikes: number): string {
  const n = COUNT_WORDS[strikes] ?? String(strikes);
  return `${n} rapid-fire bet streaks in 10 minutes.`;
}

export interface RapidClickLadder {
  /** Feed one click. Returns what to do. */
  record: (target: Element, now?: number) => LadderOutcome;
  /** Count one strike directly (e.g. an outside rapid-click signal). */
  strike: (now?: number) => LadderOutcome;
  strikes: (now?: number) => number;
  reset: () => void;
}

export function createRapidClickLadder(opts: {
  getPreset?: () => string | undefined;
  getPathname?: () => string;
} = {}): RapidClickLadder {
  let betTimes: number[] = [];
  let roundTimes: number[] = [];
  let strikeTimes: number[] = [];
  let cooldownUntil = 0;

  const strikesToLock = (): number => {
    const preset = opts.getPreset?.();
    return (preset && STRIKES_TO_LOCK_BY_PRESET[preset]) || DEFAULT_STRIKES_TO_LOCK;
  };

  const liveStrikes = (now: number): number => {
    strikeTimes = strikeTimes.filter((t) => now - t <= LADDER_WINDOW_MS);
    return strikeTimes.length;
  };

  const strike = (now: number = Date.now()): LadderOutcome => {
    liveStrikes(now);
    strikeTimes.push(now);
    cooldownUntil = now + STRIKE_COOLDOWN_MS;
    betTimes = [];
    roundTimes = [];
    const count = strikeTimes.length;
    const lockAt = strikesToLock();
    if (count >= lockAt) {
      strikeTimes = [];
      return { action: 'lock', reason: lockReasonFor(count), strikes: count };
    }
    if (count === 1) {
      return { action: 'nudge', level: 'soft', text: SOFT_NUDGE_TEXT, strikes: count };
    }
    const text = count === lockAt - 1 ? FINAL_NUDGE_TEXT : STRONG_NUDGE_TEXT;
    return { action: 'nudge', level: 'strong', text, strikes: count };
  };

  const record = (target: Element, now: number = Date.now()): LadderOutcome => {
    if (now < cooldownUntil) return { action: 'none' };
    const kind = classifyClick(target, opts.getPathname?.() ?? globalThis.location?.pathname ?? '/');
    if (kind === 'ignore') return { action: 'none' };

    if (kind === 'round') {
      roundTimes = roundTimes.filter((t) => now - t <= ROUND_BURST_WINDOW_MS);
      roundTimes.push(now);
      if (roundTimes.length >= ROUND_BURST_COUNT) return strike(now);
      return { action: 'none' };
    }

    betTimes = betTimes.filter((t) => now - t <= STANDARD_BURST_WINDOW_MS);
    betTimes.push(now);
    if (betTimes.length >= STANDARD_BURST_COUNT) return strike(now);
    return { action: 'none' };
  };

  return {
    record,
    strike,
    strikes: (now: number = Date.now()) => liveStrikes(now),
    reset: () => {
      betTimes = [];
      roundTimes = [];
      strikeTimes = [];
      cooldownUntil = 0;
    },
  };
}
