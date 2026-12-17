/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-17 */
/**
 * @vitest-environment jsdom
 * Touch Grass cover — pause-hub iframe (shown only once ready) + minimal copy.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HUB_IFRAME_ID,
  LOCK_FOOT,
  LOCK_HEADLINE,
  LOCK_LABEL,
  LOCK_TIP,
  resetTouchGrassTimeoutForTests,
  resolveTouchGrassHubOrigin,
  resolveTouchGrassHubUrl,
  TOUCH_GRASS_DURATION_MS,
  TOUCH_GRASS_HUB_ORIGIN,
  triggerTouchGrassTimeout,
} from '../../src/touch-grass-timeout';

function dispatchHubReady(origin: string = resolveTouchGrassHubOrigin()): void {
  window.dispatchEvent(
    new MessageEvent('message', {
      origin,
      data: { source: 'TILTCHECK_TOUCH_GRASS', ready: true },
    })
  );
}

function tipLine(): HTMLElement {
  return document.querySelector('.tiltcheck-lockdown-tip') as HTMLElement;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
  resetTouchGrassTimeoutForTests();
});

describe('triggerTouchGrassTimeout hub iframe', () => {
  it('embeds pause mode and does not change duration', () => {
    expect(TOUCH_GRASS_DURATION_MS).toBe(120_000);
    triggerTouchGrassTimeout('Critical tilt detected.');
    const iframe = document.getElementById(HUB_IFRAME_ID) as HTMLIFrameElement;
    expect(iframe).toBeTruthy();
    expect(iframe.src).toContain('/touch-grass?mode=pause');
  });

  it('keeps the cover if the iframe is torn down', () => {
    triggerTouchGrassTimeout('Critical tilt detected.');
    document.getElementById(HUB_IFRAME_ID)?.remove();
    expect(document.getElementById('tiltcheck-lockdown-root')).toBeTruthy();
  });

  it('falls back to local prompts when the iframe errors', () => {
    triggerTouchGrassTimeout('Critical tilt detected.');
    const iframe = document.getElementById(HUB_IFRAME_ID) as HTMLIFrameElement;
    iframe.dispatchEvent(new Event('error'));
    expect(iframe.hidden).toBe(true);
    expect(tipLine().textContent).toBe(LOCK_TIP);
    expect(document.getElementById('tiltcheck-lockdown-root')).toBeTruthy();
  });

  it('resolves pause-hub URL without casino payloads', () => {
    expect(resolveTouchGrassHubUrl()).toBe(`${TOUCH_GRASS_HUB_ORIGIN}/touch-grass?mode=pause`);
    expect(resolveTouchGrassHubUrl('http://127.0.0.1:3001')).toBe(
      'http://127.0.0.1:3001/touch-grass?mode=pause'
    );
  });

  it('sets hub iframe chrome without forwarding casino state', () => {
    triggerTouchGrassTimeout('Critical tilt detected.');
    const iframe = document.getElementById(HUB_IFRAME_ID) as HTMLIFrameElement;
    expect(iframe.title).toBe('Touch Grass games hub');
    expect(iframe.referrerPolicy).toBe('no-referrer');
    expect(iframe.src).not.toContain('cookie');
    expect(iframe.src).not.toContain('balance');
  });

  it('no-ops a second trigger while the cover is up', () => {
    triggerTouchGrassTimeout('Critical tilt detected.');
    const first = document.getElementById('tiltcheck-lockdown-root');
    triggerTouchGrassTimeout('Second call must not rebuild.');
    expect(document.getElementById('tiltcheck-lockdown-root')).toBe(first);
    expect(document.body.textContent).not.toContain('Second call must not rebuild.');
  });

  it('keeps the timer running after iframe error fallback', () => {
    triggerTouchGrassTimeout('Critical tilt detected.');
    const iframe = document.getElementById(HUB_IFRAME_ID) as HTMLIFrameElement;
    iframe.dispatchEvent(new Event('error'));
    expect(document.getElementById('lockdown-timer')).toBeTruthy();
    expect(iframe.hidden).toBe(true);
    expect(tipLine().textContent).toBe(LOCK_TIP);
  });

  it('does not treat iframe load as hub success after 4s', () => {
    vi.useFakeTimers();
    triggerTouchGrassTimeout('Critical tilt detected.');
    const iframe = document.getElementById(HUB_IFRAME_ID) as HTMLIFrameElement;
    iframe.dispatchEvent(new Event('load'));
    vi.advanceTimersByTime(4_000);
    expect(document.getElementById('tiltcheck-lockdown-root')).toBeTruthy();
    expect(document.getElementById('lockdown-timer')).toBeTruthy();
    expect(iframe.hidden).toBe(true);
    expect(tipLine().textContent).toBe(LOCK_TIP);
  });

  it('keeps the iframe when an origin-checked ready ping arrives within 4s', () => {
    vi.useFakeTimers();
    triggerTouchGrassTimeout('Critical tilt detected.');
    const iframe = document.getElementById(HUB_IFRAME_ID) as HTMLIFrameElement;
    iframe.dispatchEvent(new Event('load'));
    dispatchHubReady();
    vi.advanceTimersByTime(4_000);
    expect(iframe.hidden).toBe(false);
    expect(tipLine().textContent).toBe(LOCK_TIP);
    expect(document.getElementById('tiltcheck-lockdown-root')).toBeTruthy();
    expect(document.getElementById('lockdown-timer')).toBeTruthy();
  });

  it('rejects a ready ping from a non-hub origin and falls back after 4s', () => {
    vi.useFakeTimers();
    triggerTouchGrassTimeout('Critical tilt detected.');
    dispatchHubReady('https://evil.example');
    vi.advanceTimersByTime(4_000);
    const iframe = document.getElementById(HUB_IFRAME_ID) as HTMLIFrameElement;
    expect(iframe.hidden).toBe(true);
    expect(tipLine().textContent).toBe(LOCK_TIP);
  });

  it('forces fallback on iframe error even after a hub ready ping', () => {
    triggerTouchGrassTimeout('Critical tilt detected.');
    dispatchHubReady();
    const iframe = document.getElementById(HUB_IFRAME_ID) as HTMLIFrameElement;
    iframe.dispatchEvent(new Event('error'));
    expect(iframe.hidden).toBe(true);
    expect(tipLine().textContent).toBe(LOCK_TIP);
    expect(document.getElementById('tiltcheck-lockdown-root')).toBeTruthy();
    expect(document.getElementById('lockdown-timer')).toBeTruthy();
  });
});

describe('lock page copy', () => {
  it('shows label, headline, the true reason, countdown, one tip, short footer', () => {
    triggerTouchGrassTimeout('Three rapid-fire bet streaks in 10 minutes.');
    const root = document.getElementById('tiltcheck-lockdown-root')!;
    expect(root.querySelector('.tiltcheck-eyebrow')?.textContent).toBe(LOCK_LABEL);
    expect(root.querySelector('.tiltcheck-lockdown-headline')?.textContent).toBe(LOCK_HEADLINE);
    expect(root.querySelector('.tiltcheck-lockdown-reason')?.textContent).toBe(
      'Three rapid-fire bet streaks in 10 minutes.'
    );
    expect(root.querySelector('#lockdown-timer')).toBeTruthy();
    expect(root.querySelectorAll('.tiltcheck-lockdown-tip').length).toBe(1);
    expect(root.querySelector('.tiltcheck-lockdown-foot')?.textContent).toBe(LOCK_FOOT);
  });

  it('never shows made-up stats or the old filler', () => {
    triggerTouchGrassTimeout('Break requested.');
    const text = document.getElementById('tiltcheck-lockdown-root')!.textContent ?? '';
    expect(text).not.toMatch(/down \d+%/i);
    expect(text).not.toMatch(/spotter/i);
    expect(text).not.toMatch(/protocol/i);
    expect(text).not.toMatch(/inhale/i);
    expect(text).not.toMatch(/Recalibrate/);
    expect(text).not.toMatch(/referral code/i);
  });

  it('keeps the hub iframe hidden until it pings ready', () => {
    triggerTouchGrassTimeout('Break requested.');
    const iframe = document.getElementById(HUB_IFRAME_ID) as HTMLIFrameElement;
    expect(iframe.hidden).toBe(true);
    dispatchHubReady();
    expect(iframe.hidden).toBe(false);
  });
});
