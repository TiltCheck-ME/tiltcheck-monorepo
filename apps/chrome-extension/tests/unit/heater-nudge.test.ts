/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-17 */
/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  detectHeater,
  installHeaterNudge,
  readSessionBalance,
  HEATER_TOAST_TEXT,
} from '../../src/heater-nudge.js';
import { currentNudgeText, resetNudgesForTests, NUDGE_HOST_ID } from '../../src/nudge-toast.js';

const stops: Array<() => void> = [];

function balanceEl(text: string): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('data-balance', '1');
  el.textContent = text;
  document.body.appendChild(el);
  return el;
}

function betButton(): HTMLButtonElement {
  const b = document.createElement('button');
  b.setAttribute('data-test', 'bet-button');
  b.textContent = 'Bet';
  document.body.appendChild(b);
  return b;
}

function click(el: Element): void {
  el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

describe('heater nudge: up is measured against the session start', () => {
  afterEach(() => {
    for (const stop of stops) stop();
    stops.length = 0;
    document.body.innerHTML = '';
    resetNudgesForTests();
    vi.useRealTimers();
  });

  it('needs a real positive start and a 5% gain', () => {
    expect(detectHeater(100, 106)).toBe(true);
    expect(detectHeater(100, 101)).toBe(false);
    expect(detectHeater(0, 5)).toBe(false);
    expect(detectHeater(null, 5)).toBe(false);
  });

  it('ignores blank or ambiguous balance text instead of reading it as 0', () => {
    balanceEl('');
    expect(readSessionBalance()).toBeNull();
    document.body.innerHTML = '';
    balanceEl('1.54 0.08');
    expect(readSessionBalance()).toBeNull();
  });

  it('does not claim "up" after a blank read followed by a real one', () => {
    const bal = balanceEl('');
    const bet = betButton();
    stops.push(installHeaterNudge().stop);
    click(bet);
    bal.textContent = '1.54';
    click(bet);
    expect(currentNudgeText()).toBeNull();
  });

  it('stays quiet when a round debits then credits back to flat', () => {
    const bal = balanceEl('1.54');
    const bet = betButton();
    const handle = installHeaterNudge();
    stops.push(handle.stop);
    expect(handle.baseline()).toBe(1.54);
    click(bet); // round 1 starts at 1.54
    bal.textContent = '1.46'; // stake debited mid-round
    const cashout = document.createElement('button');
    cashout.textContent = 'Cashout';
    document.body.appendChild(cashout);
    click(cashout); // cashout is not sampled
    bal.textContent = '1.54'; // credited back: net 0
    click(bet);
    expect(currentNudgeText()).toBeNull();
    expect(handle.armed()).toBe(false);
  });

  it('nudges at the top of the page with Skip when the session is really up', () => {
    vi.useFakeTimers();
    const bal = balanceEl('100');
    const bet = betButton();
    const onSkip = vi.fn();
    const handle = installHeaterNudge(document, { onSkip });
    stops.push(handle.stop);
    click(bet);
    bal.textContent = '120';
    click(bet);
    expect(currentNudgeText()).toBe(HEATER_TOAST_TEXT);
    const shadow = document.getElementById(NUDGE_HOST_ID)!.shadowRoot!;
    expect(shadow.querySelector('style')?.textContent).toContain('top: 16px');
    expect(shadow.querySelector('style')?.textContent).toContain('z-index: 2147483647');
    (shadow.querySelector('.action') as HTMLButtonElement).click();
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(handle.armed()).toBe(false);
  });

  it('auto-hides after about 10 seconds', () => {
    vi.useFakeTimers();
    const bal = balanceEl('100');
    const bet = betButton();
    stops.push(installHeaterNudge().stop);
    bal.textContent = '120';
    click(bet);
    expect(currentNudgeText()).toBe(HEATER_TOAST_TEXT);
    vi.advanceTimersByTime(10_000);
    expect(currentNudgeText()).toBeNull();
  });
});
