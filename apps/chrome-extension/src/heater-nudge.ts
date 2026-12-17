/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-17 */
/**
 * heater-nudge.ts
 * Win-streak nudge: "you're up, lock half."
 * Non-custodial: reads the on-page balance only, never touches funds.
 *
 * "Up" means up against the SESSION START balance, read at a clean moment:
 *   - Baseline = first readable balance (on install or the first bet click).
 *   - Samples only on bet / round-start clicks, captured before the site debits the stake,
 *     so a mid-round debit/credit (Chicken, Mines cashouts) cannot fake a win.
 *   - Blank or ambiguous balance text is ignored (it used to parse as 0, and anything
 *     after a 0 counted as a win).
 * Before Dec 2026 it compared each click to the previous click from any element whose
 * class contained "balance", so a single cashout credit after a debit read as "up"
 * while the session was flat.
 */

import { CASINO_SELECTORS } from './extractor.js';
import { parseMoney } from './chase-warning.js';
import { classifyClick } from './rapid-click-ladder.js';
import { showNudge, NUDGE_DEFAULT_MS, type NudgeHandle } from './nudge-toast.js';
import { countBetaEvent } from './beta-telemetry.js';

export const HEATER_TOAST_TEXT = "You're up right now. Lock half this win before the house claws it back.";
export const HEATER_CAP_TEXT = "You're up. Lock half before it swings back. Skip anytime.";
/** Balance must be at least 5% above the session start to call it "up". */
export const HEATER_RATIO = 1.05;

export type HeaterHandle = {
  stop: () => void;
  armed: () => boolean;
  /** Session start balance the "up" claim is measured against, or null if never read. */
  baseline: () => number | null;
};

export interface HeaterOptions {
  /** Called when the player taps Skip. Used to release any ClickCheck pause. */
  onSkip?: () => void;
}

/** True only when `nextBalance` is a real gain over a real, positive start balance. */
export function detectHeater(startBalance: number | null, nextBalance: number | null): boolean {
  if (startBalance == null || nextBalance == null) return false;
  if (!Number.isFinite(startBalance) || !Number.isFinite(nextBalance)) return false;
  if (startBalance <= 0) return false;
  return nextBalance > startBalance && nextBalance / startBalance >= HEATER_RATIO;
}

/** Reads the site's balance with its known selector, else an explicit [data-balance]. Null when unclear. */
export function readSessionBalance(doc: Document = document): number | null {
  const hostname = doc.location?.hostname ?? '';
  const entry = CASINO_SELECTORS.find((item) => item.domain !== '*' && hostname.includes(item.domain));
  const selectors = [entry?.selectors.balance, '[data-balance]'].filter(Boolean) as string[];
  for (const selector of selectors) {
    const el = doc.querySelector(selector);
    if (!el) continue;
    const raw = el.getAttribute('data-value') || el.getAttribute('value') || el.textContent;
    const value = parseMoney(raw);
    if (value !== null && Number.isFinite(value) && value >= 0) return value;
  }
  return null;
}

export function installHeaterNudge(doc: Document = document, opts: HeaterOptions = {}): HeaterHandle {
  let start: number | null = readSessionBalance(doc);
  if (start !== null && start <= 0) start = null;
  let lastPeakShown: number | null = null;
  let armed = false;
  let stopped = false;
  let nudge: NudgeHandle | null = null;

  const onClick = (event: Event): void => {
    if (stopped) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    // Only bet / round-start clicks: settled balance, before this bet is debited.
    if (classifyClick(target, doc.location?.pathname ?? '/') === 'ignore') return;

    const now = readSessionBalance(doc);
    if (now === null) return;
    if (start === null) {
      if (now > 0) start = now;
      return;
    }
    if (!detectHeater(start, now)) return;
    // Once per new high: re-nudge only after another 5% climb.
    if (lastPeakShown !== null && now < lastPeakShown * HEATER_RATIO) return;
    lastPeakShown = now;
    armed = true;
    countBetaEvent('nudge_shown');
    nudge = showNudge(
      {
        text: HEATER_TOAST_TEXT,
        level: 'soft',
        durationMs: NUDGE_DEFAULT_MS,
        actionLabel: 'Skip',
        onAction: () => {
          armed = false;
          opts.onSkip?.();
        },
      },
      doc
    );
  };

  doc.addEventListener('click', onClick, true);

  return {
    stop: () => {
      stopped = true;
      doc.removeEventListener('click', onClick, true);
      nudge?.dismiss();
    },
    armed: () => armed,
    baseline: () => start,
  };
}
