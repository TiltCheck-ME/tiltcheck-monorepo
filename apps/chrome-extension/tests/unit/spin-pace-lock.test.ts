/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-17 */
/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  installSpinPaceLock,
  PACE_HOST_ID,
  PACE_LOCK_MS,
  PACE_TOAST_TEXT,
  PACE_BUTTON_TITLE,
} from '../../src/spin-pace-lock.js';
import { currentNudgeText, resetNudgesForTests } from '../../src/nudge-toast.js';

function spinButton(label = 'Spin'): HTMLButtonElement {
  const button = document.createElement('button');
  button.className = 'spin-button';
  button.textContent = label;
  document.body.appendChild(button);
  return button;
}

function chip(): HTMLElement | null {
  return document.getElementById(PACE_HOST_ID)?.shadowRoot?.querySelector('.chip') ?? null;
}

/** The on-page explainer shown when a click lands during the pause. */
function toast(): { textContent: string | null; style: { display: string } } {
  const text = currentNudgeText();
  return { textContent: text, style: { display: text ? 'block' : 'none' } };
}

async function flush(): Promise<void> {
  await Promise.resolve();
}

const handles: Array<{ stop: () => void }> = [];

function install() {
  const handle = installSpinPaceLock();
  handles.push(handle);
  return handle;
}

async function startLockAfterClick(): Promise<void> {
  await flush();
  vi.advanceTimersByTime(0);
}

describe('installSpinPaceLock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-09T15:00:00.000Z'));
    document.body.innerHTML = '';
    document.head.innerHTML = '';
  });

  afterEach(() => {
    for (const handle of handles) handle.stop();
    handles.length = 0;
    resetNudgesForTests();
    window.history.pushState({}, '', '/');
    vi.useRealTimers();
  });

  it('locks an allowed spin for 2000ms and shows 2', async () => {
    const button = spinButton();
    let spins = 0;
    button.addEventListener('click', () => {
      spins += 1;
    });
    const handle = install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(spins).toBe(1);
    await flush();
    expect(button.disabled).toBe(false);
    expect(handle.lockUntil()).toBe(0);
    vi.advanceTimersByTime(0);
    expect(handle.lockUntil()).toBe(Date.now() + PACE_LOCK_MS);
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe('Spin');
    expect(chip()?.textContent).toBe('Paused 2s');
  });

  it('shows 1 after 1000ms and keeps the button disabled', async () => {
    const button = spinButton();
    const handle = install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    vi.advanceTimersByTime(1000);
    expect(chip()?.textContent).toBe('Paused 1s');
    expect(button.disabled).toBe(true);
  });

  it('swallows a spin click during the lock without adding time', async () => {
    const button = spinButton();
    let spins = 0;
    button.addEventListener('click', () => {
      spins += 1;
    });
    const handle = install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    const until = handle.lockUntil();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(spins).toBe(1);
    expect(handle.lockUntil()).toBe(until);
    expect(toast()?.textContent).toBe(PACE_TOAST_TEXT);
    expect(toast()?.style.display).toBe('block');
  });

  it('shows the toast when the click lands on the chip', async () => {
    const button = spinButton();
    const handle = install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    chip()?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    chip()?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(toast()?.style.display).toBe('block');
  });

  it('restores the button and clears the chip and toast at 2000ms', async () => {
    const button = spinButton();
    install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    chip()?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    vi.advanceTimersByTime(PACE_LOCK_MS);
    expect(button.disabled).toBe(false);
    expect(button.textContent).toBe('Spin');
    expect(chip()?.style.display).toBe('none');
  });

  it('ignores a click that is not a spin control', async () => {
    const other = document.createElement('button');
    other.textContent = 'Chat';
    document.body.appendChild(other);
    const handle = install();
    other.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    expect(handle.lockUntil()).toBe(0);
    expect(document.getElementById(PACE_HOST_ID)?.shadowRoot?.querySelector('.chip')?.style.display).not.toBe('flex');
  });

  it('starts a fresh 2000ms lock on the next allowed spin', async () => {
    const button = spinButton();
    const handle = install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    vi.advanceTimersByTime(PACE_LOCK_MS);
    const start = Date.now();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    expect(handle.lockUntil()).toBe(start + PACE_LOCK_MS);
  });

  it('disables a spin button inserted during the lock', async () => {
    const button = spinButton();
    install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    const redrawn = spinButton('Spin again');
    vi.advanceTimersByTime(250);
    expect(redrawn.disabled).toBe(true);
  });

  it('keeps the stylesheet inside the shadow root', async () => {
    const button = spinButton();
    install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    const root = document.getElementById(PACE_HOST_ID)?.shadowRoot;
    expect(root?.querySelector('style')?.textContent).toContain('pointer-events: none');
    expect(document.head.querySelector('style')).toBeNull();
    expect(document.body.querySelector(':scope > style')).toBeNull();
  });

  it('re-enables a spin button that its own click listener disabled during the lock', async () => {
    const button = spinButton();
    button.addEventListener('click', () => {
      button.disabled = true;
    });
    install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await flush();
    expect(button.disabled).toBe(true);
    vi.advanceTimersByTime(0);
    vi.advanceTimersByTime(PACE_LOCK_MS);
    expect(button.disabled).toBe(false);
  });

  it('does not re-enable a spin button that was already disabled before the lock', async () => {
    const disabledSpin = spinButton('Disabled');
    disabledSpin.disabled = true;
    const enabledSpin = spinButton('Enabled');
    install();
    enabledSpin.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    expect(disabledSpin.disabled).toBe(true);
    expect(enabledSpin.disabled).toBe(true);
    vi.advanceTimersByTime(PACE_LOCK_MS);
    expect(disabledSpin.disabled).toBe(true);
    expect(enabledSpin.disabled).toBe(false);
  });

  it('starts lock when clicked spin is replaced before the timer runs', async () => {
    const oldButton = spinButton('Old');
    const handle = install();
    oldButton.addEventListener('click', () => {
      oldButton.remove();
      spinButton('New');
    });
    oldButton.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    expect(handle.lockUntil()).toBe(Date.now() + PACE_LOCK_MS);
    const newButton = document.querySelector('.spin-button') as HTMLButtonElement;
    expect(newButton.textContent).toBe('New');
    vi.advanceTimersByTime(250);
    expect(newButton.disabled).toBe(true);
  });

  it('does not treat typing in chat as a bet', async () => {
    const chat = document.createElement('textarea');
    chat.id = 'chat';
    document.body.appendChild(chat);
    const handle = install();
    chat.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    chat.dispatchEvent(new InputEvent('input', { bubbles: true, data: 'brb chasing a bonus' }));
    await flush();
    vi.advanceTimersByTime(0);
    expect(handle.lockUntil()).toBe(0);
    expect(toast()?.style.display === 'block').toBe(false);
  });

  it('does not start a lock after stop() before the timer', async () => {
    const button = spinButton();
    const handle = install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    handle.stop();
    await flush();
    vi.advanceTimersByTime(0);
    expect(document.getElementById(PACE_HOST_ID)).toBeNull();
    expect(handle.lockUntil()).toBe(0);
    expect(button.disabled).toBe(false);
  });

  it('locks Stake Originals data-test="bet-button" for 2000ms', async () => {
    const button = document.createElement('button');
    button.setAttribute('data-test', 'bet-button');
    button.innerHTML = '<span>Bet</span>';
    document.body.appendChild(button);

    const handle = install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();

    expect(handle.lockUntil()).toBe(Date.now() + PACE_LOCK_MS);
    expect(button.disabled).toBe(true);
    expect(chip()?.textContent).toBe('Paused 2s');
  });

  it('locks button with text heuristic "Play" without explicit spin classes', async () => {
    const button = document.createElement('button');
    button.className = 'variant-action-hash123';
    button.textContent = 'Play';
    document.body.appendChild(button);

    const handle = install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();

    expect(handle.lockUntil()).toBe(Date.now() + PACE_LOCK_MS);
    expect(button.disabled).toBe(true);
  });

  it('does not lock navigation button like "Bet History"', async () => {
    const button = document.createElement('button');
    button.textContent = 'Bet History';
    document.body.appendChild(button);

    const handle = install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();

    expect(handle.lockUntil()).toBe(0);
    expect(button.disabled).toBe(false);
  });

  it('labels every paused button and clears the label after', async () => {
    const button = spinButton();
    install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    expect(button.title).toBe(PACE_BUTTON_TITLE);
    expect(button.dataset.tiltcheckPaused).toBe('clickcheck');
    vi.advanceTimersByTime(PACE_LOCK_MS);
    expect(button.hasAttribute('title')).toBe(false);
    expect(button.dataset.tiltcheckPaused).toBeUndefined();
  });

  it('never leaves a button greyed when the site enables it during the pause', async () => {
    const button = spinButton('Bet');
    const go = spinButton('Go');
    go.disabled = true; // site has it disabled at round start
    install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    go.disabled = false; // site enables it mid-pause
    vi.advanceTimersByTime(250);
    vi.advanceTimersByTime(PACE_LOCK_MS);
    expect(go.disabled).toBe(false);
  });

  it('Skip on the explainer gives the button back right away', async () => {
    const button = spinButton();
    const handle = install();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(toast().textContent).toBe(PACE_TOAST_TEXT);
    handle.releaseNow();
    expect(button.disabled).toBe(false);
    expect(handle.lockUntil()).toBe(0);
  });

  it('does not brake on click-heavy originals like Chicken', async () => {
    window.history.pushState({}, '', '/casino/games/chicken');
    const bet = document.createElement('button');
    bet.setAttribute('data-test', 'bet-button');
    bet.textContent = 'Bet';
    document.body.appendChild(bet);
    const handle = install();
    bet.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    expect(handle.lockUntil()).toBe(0);
    expect(bet.disabled).toBe(false);
  });

  it('does not brake on bet-size buttons (2x, half)', async () => {
    const dbl = document.createElement('button');
    dbl.className = 'bet-amount-double';
    dbl.textContent = '2x';
    document.body.appendChild(dbl);
    const handle = install();
    dbl.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await startLockAfterClick();
    expect(handle.lockUntil()).toBe(0);
  });
});
