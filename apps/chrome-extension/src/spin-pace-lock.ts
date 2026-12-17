/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-17 */
/**
 * spin-pace-lock.ts
 * Pacing circuit breaker for rapid betting / slot spin clicks.
 * Non-custodial: client-side DOM throttling with zero custody of player funds.
 */

import { playAudioCue } from './audio-alerts.js';
import { recordActivityFeedEvent } from './activity-feed.js';
import { showNudge } from './nudge-toast.js';
import { classifyClick, isClickHeavyGamePath } from './rapid-click-ladder.js';

export const PACE_LOCK_MS = 2000;
export const PACE_TICK_MS = 250;
export const PACE_TOAST_TEXT = 'Paused by ClickCheck: 2s between bets. Turn it off in TiltCheck settings.';
/** Label stamped on every button ClickCheck pauses, so nothing is greyed out without a reason. */
export const PACE_BUTTON_TITLE = 'Paused by ClickCheck (2s between bets). Turn it off in TiltCheck settings.';
export const PACE_HOST_ID = 'tiltcheck-pace-host';

export const SPIN_CONTROL_SELECTOR = [
  'button[data-test*="bet"]',
  'button[data-test*="play"]',
  'button[data-test*="spin"]',
  '[data-test="bet-button"]',
  '[data-test="play-button"]',
  '[data-test="spin-button"]',
  '[data-testid*="bet"]',
  '[data-testid*="spin"]',
  '[data-testid*="play"]',
  'button[class*="bet" i]',
  'button[class*="spin" i]',
  'button[class*="play" i]',
  '[data-action="bet"]',
  '[data-action="spin"]',
  'button[aria-label*="spin" i]',
  'button[aria-label*="bet" i]',
  'button[aria-label*="play" i]',
  '.game-controls button',
  '#spin-button',
  '.play-btn',
  '.spin-btn',
].join(', ');

export function findSpinControl(target: Element): HTMLElement | null {
  if (!(target instanceof Element)) return null;

  const selectorMatch = target.closest<HTMLElement>(SPIN_CONTROL_SELECTOR);
  if (selectorMatch) return selectorMatch;

  const button = target.closest<HTMLElement>('button, [role="button"], input[type="button"], input[type="submit"]');
  if (!button) return null;

  const dataTest = (button.getAttribute('data-test') || button.getAttribute('data-testid') || '').toLowerCase();
  if (dataTest.includes('bet') || dataTest.includes('spin') || dataTest.includes('play') || dataTest.includes('roll')) {
    return button;
  }

  const aria = (button.getAttribute('aria-label') || button.getAttribute('title') || '').toLowerCase();
  if (aria.includes('spin') || aria.includes('bet') || aria.includes('play') || aria.includes('roll')) {
    return button;
  }

  const text = (button.textContent || '').trim().toLowerCase();
  if (/^(bet|spin|play|start|roll|deal|double|split|hit|stand)(\s+.*)?$/i.test(text) && text.length <= 25) {
    if (!text.includes('history') && !text.includes('slip') && !text.includes('rules') && !text.includes('detail') && !text.includes('sport')) {
      return button;
    }
  }

  return null;
}

export type PaceLockHandle = {
  stop: () => void;
  lockUntil: () => number;
  /** End the current pause right now and give every paused button back. */
  releaseNow: () => void;
};

export function installSpinPaceLock(doc: Document = document): PaceLockHandle {
  let lockUntil = 0;
  let anchor: Element | null = null;
  let tickId: ReturnType<typeof setInterval> | null = null;
  let stopped = false;
  const priorDisabled = new Map<HTMLButtonElement, boolean>();
  const priorTitle = new Map<HTMLButtonElement, string | null>();

  const host = doc.createElement('div');
  host.id = PACE_HOST_ID;
  const shadow = host.attachShadow({ mode: 'open' });

  const style = doc.createElement('style');
  style.textContent = `
    :host { position: fixed; inset: 0; z-index: 2147483646; pointer-events: none; }
    .chip {
      position: fixed;
      display: none;
      align-items: center;
      justify-content: center;
      pointer-events: auto;
      box-sizing: border-box;
      background: rgba(15, 17, 21, 0.92);
      border: 2px solid #17c3b2;
      border-radius: 6px;
      color: #ffffff;
      font: 700 0.95rem ui-monospace, monospace;
      white-space: nowrap;
    }
  `;

  const chip = doc.createElement('div');
  chip.className = 'chip';
  chip.title = PACE_BUTTON_TITLE;
  shadow.append(style, chip);
  doc.body.append(host);

  const matches = (): HTMLElement[] => {
    const list = Array.from(doc.querySelectorAll<HTMLElement>(SPIN_CONTROL_SELECTOR));
    if (anchor instanceof HTMLElement && !list.includes(anchor)) {
      list.push(anchor);
    }
    return list;
  };

  let explained = false;
  const showToast = (): void => {
    if (explained) return;
    explained = true;
    showNudge(
      { text: PACE_TOAST_TEXT, level: 'soft', durationMs: PACE_LOCK_MS + 2_000, actionLabel: 'Skip', onAction: () => release() },
      doc
    );
  };

  const hideToast = (): void => {
    explained = false;
  };

  const placeChip = (target: Element): void => {
    const rect = target.getBoundingClientRect();
    chip.style.display = 'flex';
    chip.style.left = `${rect.left}px`;
    chip.style.top = `${rect.top}px`;
    chip.style.width = `${Math.max(rect.width, 96)}px`;
    chip.style.height = `${Math.max(rect.height, 32)}px`;
  };

  const release = (): void => {
    if (tickId !== null) {
      clearInterval(tickId);
      tickId = null;
    }
    for (const [button, wasDisabled] of priorDisabled) {
      // Only undo what ClickCheck did. Never force a button back to disabled: the site may
      // have enabled it during the pause, and a stale "disabled" leaves it greyed and dead.
      if (!wasDisabled) button.disabled = false;
      delete button.dataset.tiltcheckPaused;
      const title = priorTitle.get(button);
      if (title == null) button.removeAttribute('title');
      else button.setAttribute('title', title);
    }
    priorDisabled.clear();
    priorTitle.clear();
    chip.style.display = 'none';
    hideToast();
    anchor = null;
    lockUntil = 0;
  };

  const applyLockVisuals = (): void => {
    const left = lockUntil - Date.now();
    if (left <= 0) {
      release();
      return;
    }
    chip.textContent = `Paused ${Math.ceil(left / 1000)}s`;
    const current = matches();
    for (const el of current) {
      if (el instanceof HTMLButtonElement) {
        if (!priorDisabled.has(el)) {
          // The site already disabled it: leave it to the site entirely.
          if (el.disabled) continue;
          priorDisabled.set(el, false);
        }
        if (!priorTitle.has(el)) priorTitle.set(el, el.getAttribute('title'));
        el.disabled = true;
        el.dataset.tiltcheckPaused = 'clickcheck';
        el.setAttribute('title', PACE_BUTTON_TITLE);
      }
    }
    const liveAnchor = anchor && anchor.isConnected ? anchor : (current[0] ?? null);
    anchor = liveAnchor;
    if (liveAnchor) {
      placeChip(liveAnchor);
    } else {
      chip.style.display = 'none';
    }
  };

  const startLock = (spin: Element): void => {
    lockUntil = Date.now() + PACE_LOCK_MS;
    const connected = matches();
    anchor = spin.isConnected ? spin : (connected[0] ?? null);
    hideToast();
    applyLockVisuals();
    if (tickId !== null) {
      clearInterval(tickId);
    }
    tickId = setInterval(applyLockVisuals, PACE_TICK_MS);
    void recordActivityFeedEvent('Spin brake locked spin button (2s cooldown enforced)', 'info');
  };

  const swallow = (event: Event): void => {
    event.preventDefault();
    event.stopPropagation();
    showToast();
    playAudioCue('spin_brake');
    void recordActivityFeedEvent('Rapid spin click blocked by 2s pace brake', 'warn');
  };

  const onDocumentClick = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const spin = findSpinControl(target);
    if (!spin) return;
    // Click-heavy originals (Chicken, Mines...) need several clicks per round; a 2s brake
    // there greys out Go / Cashout mid-round. The mash ladder counts their rounds instead.
    if (isClickHeavyGamePath(doc.location?.pathname ?? '/')) return;
    // Bet-size buttons (2x, half, max...) and Cashout are not bets.
    if (classifyClick(target, doc.location?.pathname ?? '/') !== 'bet') return;
    if (Date.now() < lockUntil) {
      swallow(event);
      return;
    }
    if (spin instanceof HTMLButtonElement && !priorDisabled.has(spin)) {
      priorDisabled.set(spin, spin.disabled);
    }
    setTimeout(() => {
      if (stopped) return;
      startLock(spin);
    }, 0);
  };

  const onChipClick = (event: Event): void => {
    if (Date.now() >= lockUntil) return;
    swallow(event);
  };

  chip.addEventListener('click', onChipClick);
  doc.addEventListener('click', onDocumentClick, true);

  const stop = (): void => {
    stopped = true;
    doc.removeEventListener('click', onDocumentClick, true);
    release();
    host.remove();
  };

  return {
    stop,
    lockUntil: () => lockUntil,
    releaseNow: () => release(),
  };
}
