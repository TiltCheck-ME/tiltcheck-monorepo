/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-17 */

/**
 * Touch Grass Timeout — fullscreen, non-dismissible pause until duration elapses.
 * Minimal by design: label, headline, the true reason, countdown ring, one tip line.
 * The pause-hub iframe only shows once the hub pings ready; otherwise the tip line stands alone.
 * No stats on this page unless the caller passes a real one in `reason`.
 *
 * Risk: undismissable by design — future popup settings must require explicit opt-in
 * for duration and policy (accessibility + platform ToS posture).
 * Hub iframe is same-origin or tiltcheck.me only. No casino DOM, cookies, balances, or
 * postMessage payloads are forwarded. Iframe `load` is not success — the hub must
 * origin-check-ping `{ source: 'TILTCHECK_TOUCH_GRASS', ready: true }` within 4s.
 */

import { playAudioCue } from './audio-alerts.js';
import { countBetaEvent } from './beta-telemetry.js';

export const TOUCH_GRASS_DURATION_MS = 120_000;

export const TOUCH_GRASS_HUB_ORIGIN = 'https://tiltcheck.me';
export const TOUCH_GRASS_HUB_PAUSE_PATH = '/touch-grass?mode=pause';
export const TOUCH_GRASS_HUB_READY_SOURCE = 'TILTCHECK_TOUCH_GRASS';
export const HUB_IFRAME_ID = 'tiltcheck-lockdown-hub';
const HUB_IFRAME_LOAD_TIMEOUT_MS = 4_000;

/** Lock page copy. Keep it short: one reason line, one tip line. */
export const LOCK_LABEL = 'Touch Grass';
export const LOCK_HEADLINE = 'Hold up.';
export const LOCK_TIP = 'Get water. The house edge will still be there.';
export const LOCK_FOOT = 'Locked till zero.';

export function resolveTouchGrassHubUrl(origin: string = TOUCH_GRASS_HUB_ORIGIN): string {
  return `${origin}${TOUCH_GRASS_HUB_PAUSE_PATH}`;
}

export function resolveTouchGrassHubOrigin(): string {
  const hostname = globalThis.location?.hostname;
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return globalThis.location.origin;
  }
  return TOUCH_GRASS_HUB_ORIGIN;
}

function isTouchGrassHubReadyPing(event: MessageEvent, expectedOrigin: string): boolean {
  if (event.origin !== expectedOrigin) {
    return false;
  }
  const data = event.data;
  if (data == null || typeof data !== 'object') {
    return false;
  }
  const payload = data as { source?: unknown; ready?: unknown };
  return payload.source === TOUCH_GRASS_HUB_READY_SOURCE && payload.ready === true;
}

const LOCKDOWN_ROOT_ID = 'tiltcheck-lockdown-root';
const TIMER_ID = 'lockdown-timer';

let overlayActive = false;
let overlayHubMessageListener: ((event: MessageEvent) => void) | null = null;

export function isTouchGrassActive(): boolean {
  return overlayActive;
}

/** Test-only: release the overlay latch after jsdom teardown. Does not change live dismiss rules. */
export function resetTouchGrassTimeoutForTests(): void {
  overlayActive = false;
  if (overlayHubMessageListener !== null) {
    window.removeEventListener('message', overlayHubMessageListener);
    overlayHubMessageListener = null;
  }
}

export function blockBettingUI(block: boolean): void {
  const betButtons = document.querySelectorAll<HTMLElement>(
    'button[class*="bet"], button[class*="spin"], [data-action="bet"], [data-action="spin"]'
  );

  betButtons.forEach((btn) => {
    if (block) {
      if (btn instanceof HTMLButtonElement) {
        btn.disabled = true;
      }
      btn.style.opacity = '0.5';
      btn.style.cursor = 'not-allowed';
      btn.dataset.tiltguardBlocked = 'true';
    } else if (btn.dataset.tiltguardBlocked) {
      if (btn instanceof HTMLButtonElement) {
        btn.disabled = false;
      }
      btn.style.opacity = '';
      btn.style.cursor = '';
      delete btn.dataset.tiltguardBlocked;
    }
  });
}

function injectLockdownStyles(root: HTMLElement): void {
  const style = document.createElement('style');
  style.textContent = `
    #${LOCKDOWN_ROOT_ID} {
      position: fixed !important;
      top: 0 !important;
      left: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      background: #0f1115 !important;
      z-index: 2147483647 !important;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace;
      color: #ff4a4a;
      box-sizing: border-box;
      padding: 1.5rem;
      overflow-y: auto;
      user-select: none;
    }

    #${LOCKDOWN_ROOT_ID} .tiltcheck-lockdown-inner {
      width: 100%;
      max-width: 32rem;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }

    #${LOCKDOWN_ROOT_ID} .tiltcheck-eyebrow {
      font-size: 0.6875rem;
      font-weight: 800;
      letter-spacing: 0.28em;
      text-transform: uppercase;
      color: #ff4a4a;
      margin-bottom: 0.75rem;
    }

    #${LOCKDOWN_ROOT_ID} .tiltcheck-lockdown-headline {
      font-size: 1.625rem;
      font-weight: 900;
      letter-spacing: -0.02em;
      color: #ffffff;
      margin: 0 0 0.75rem;
      line-height: 1.15;
    }

    #${LOCKDOWN_ROOT_ID} .tiltcheck-lockdown-reason {
      font-size: 0.875rem;
      line-height: 1.45;
      color: rgba(255, 255, 255, 0.82);
      margin: 0 0 1.25rem;
      max-width: 28rem;
    }

    /* Center stage: pacer ring + timer digits */
    .tiltcheck-pacer-stage {
      position: relative;
      width: 250px;
      height: 250px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 1rem 0 1.5rem;
    }

    .tiltcheck-breath-pacer {
      position: absolute;
      width: 200px;
      height: 200px;
      border: 4px solid #ff4a4a;
      border-radius: 50%;
      box-shadow: 0 0 15px rgba(255, 74, 74, 0.2);
      animation: tiltcheck-breath-pacer 8s ease-in-out infinite;
      pointer-events: none;
    }

    #${TIMER_ID} {
      font-size: 3.5rem;
      font-weight: bold;
      color: #ffffff;
      z-index: 10;
      font-variant-numeric: tabular-nums;
      line-height: 1;
      text-shadow: 0 2px 20px rgba(0, 0, 0, 0.5);
    }

    @keyframes tiltcheck-breath-pacer {
      0%, 100% {
        transform: scale(0.6);
        opacity: 0.3;
        box-shadow: 0 0 10px rgba(255, 74, 74, 0.1);
      }
      50% {
        transform: scale(1.1);
        opacity: 0.9;
        border-color: #4affb4;
        box-shadow: 0 0 30px rgba(74, 255, 180, 0.4);
      }
    }

    #${HUB_IFRAME_ID} {
      width: 100%;
      max-width: 32rem;
      height: 18rem;
      margin: 0.75rem 0 1rem;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: #111318;
      pointer-events: auto;
    }

    #${LOCKDOWN_ROOT_ID} .tiltcheck-lockdown-tip {
      margin: 0 0 0.5rem;
      color: rgba(245, 245, 245, 0.85);
      font-size: 0.875rem;
      line-height: 1.5;
    }

    #${LOCKDOWN_ROOT_ID} .tiltcheck-lockdown-foot {
      font-size: 0.6875rem;
      line-height: 1.45;
      color: rgba(255, 255, 255, 0.45);
      margin: 1.25rem 0 0;
      max-width: 26rem;
    }
  `;
  root.insertBefore(style, root.firstChild);
}

/**
 * Full-viewport lock. Undismissable until the countdown completes.
 */
export function triggerTouchGrassTimeout(reason: string, durationMs: number = TOUCH_GRASS_DURATION_MS): void {
  if (overlayActive) {
    return;
  }
  overlayActive = true;
  countBetaEvent('break_taken');
  playAudioCue('cooldown_chime');

  blockBettingUI(true);

  const existing = document.getElementById(LOCKDOWN_ROOT_ID);
  if (existing) {
    existing.remove();
  }

  const root = document.createElement('div');
  root.id = LOCKDOWN_ROOT_ID;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute(
    'aria-label',
    'Touch Grass timeout'
  );

  injectLockdownStyles(root);

  const inner = document.createElement('div');
  inner.className = 'tiltcheck-lockdown-inner';

  const eyebrow = document.createElement('div');
  eyebrow.className = 'tiltcheck-eyebrow';
  eyebrow.textContent = LOCK_LABEL;

  const headline = document.createElement('h1');
  headline.className = 'tiltcheck-lockdown-headline';
  headline.textContent = LOCK_HEADLINE;

  const reasonEl = document.createElement('p');
  reasonEl.className = 'tiltcheck-lockdown-reason';
  reasonEl.textContent = reason;

  const stage = document.createElement('div');
  stage.className = 'tiltcheck-pacer-stage';

  const breathRing = document.createElement('div');
  breathRing.className = 'tiltcheck-breath-pacer';
  breathRing.setAttribute('aria-hidden', 'true');

  const timerWrap = document.createElement('div');
  timerWrap.id = TIMER_ID;
  timerWrap.setAttribute('aria-live', 'polite');
  timerWrap.setAttribute('aria-atomic', 'true');

  const tip = document.createElement('p');
  tip.className = 'tiltcheck-lockdown-tip';
  tip.textContent = LOCK_TIP;

  const foot = document.createElement('p');
  foot.className = 'tiltcheck-lockdown-foot';
  foot.textContent = LOCK_FOOT;

  const hubOrigin = resolveTouchGrassHubOrigin();
  const iframe = document.createElement('iframe');
  iframe.id = HUB_IFRAME_ID;
  iframe.title = 'Touch Grass games hub';
  iframe.src = resolveTouchGrassHubUrl(hubOrigin);
  iframe.referrerPolicy = 'no-referrer';
  // Hidden until the hub proves it loaded; no empty box on screen.
  iframe.hidden = true;

  stage.appendChild(breathRing);
  stage.appendChild(timerWrap);

  inner.appendChild(eyebrow);
  inner.appendChild(headline);
  if (reason.trim()) inner.appendChild(reasonEl);
  inner.appendChild(stage);
  inner.appendChild(tip);
  inner.appendChild(iframe);
  inner.appendChild(foot);
  root.appendChild(inner);
  document.body.appendChild(root);

  const stopBlocking = (e: Event) => {
    if (e.target === iframe) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  };

  const captureOpts = { capture: true };
  root.addEventListener('click', stopBlocking, captureOpts);
  root.addEventListener('mousedown', stopBlocking, captureOpts);
  root.addEventListener('mouseup', stopBlocking, captureOpts);
  root.addEventListener('keydown', stopBlocking, captureOpts);
  root.addEventListener('touchstart', stopBlocking, captureOpts);
  document.addEventListener('keydown', stopBlocking, captureOpts);

  let hubSettled = false;
  let hubLoadTimeoutId: ReturnType<typeof setTimeout> | null = null;

  const showCspFallback = (force = false) => {
    if (hubSettled && !force) {
      return;
    }
    hubSettled = true;
    if (hubLoadTimeoutId !== null) {
      clearTimeout(hubLoadTimeoutId);
      hubLoadTimeoutId = null;
    }
    iframe.hidden = true;
    iframe.setAttribute('aria-hidden', 'true');
  };

  const onHubMessage = (event: MessageEvent) => {
    if (hubSettled) {
      return;
    }
    if (!isTouchGrassHubReadyPing(event, hubOrigin)) {
      return;
    }
    hubSettled = true;
    if (hubLoadTimeoutId !== null) {
      clearTimeout(hubLoadTimeoutId);
      hubLoadTimeoutId = null;
    }
    iframe.hidden = false;
    iframe.removeAttribute('aria-hidden');
  };

  overlayHubMessageListener = onHubMessage;
  window.addEventListener('message', onHubMessage);

  iframe.addEventListener('error', () => {
    showCspFallback(true);
  });

  hubLoadTimeoutId = window.setTimeout(() => {
    hubLoadTimeoutId = null;
    if (!hubSettled) {
      showCspFallback();
    }
  }, HUB_IFRAME_LOAD_TIMEOUT_MS);

  let countdownIntervalId: ReturnType<typeof setInterval> | null = null;
  const started = Date.now();

  const finish = () => {
    if (countdownIntervalId !== null) {
      clearInterval(countdownIntervalId);
      countdownIntervalId = null;
    }
    if (hubLoadTimeoutId !== null) {
      clearTimeout(hubLoadTimeoutId);
      hubLoadTimeoutId = null;
    }
    window.removeEventListener('message', onHubMessage);
    overlayHubMessageListener = null;
    root.remove();
    document.removeEventListener('keydown', stopBlocking, captureOpts);
    blockBettingUI(false);
    overlayActive = false;
  };

  const tick = () => {
    const left = Math.max(0, durationMs - (Date.now() - started));
    const sec = Math.ceil(left / 1000);
    timerWrap.textContent = `${sec}`;

    if (left <= 0) {
      finish();
    }
  };

  tick();
  countdownIntervalId = window.setInterval(tick, 250);
}
