// Copyright (c) 2026 Jamie Vargas. All rights reserved.
/**
 * @vitest-environment jsdom
 * @vitest-environment-options {"url": "https://stake.com/casino/games/dice"}
 *
 * TiltCheck bookmark on a Stake-like page. Markup here is a stand-in, not captured from Stake.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runBookmark, GLOBAL_KEY } from '../../src/bookmark/boot.js';
import { COPY, CLICKCHECK_PAUSE_MS, TOUCH_GRASS_MS, type BookmarkHandle } from '../../src/bookmark/app.js';
import { currentNudgeText, resetNudgesForTests } from '../../src/bookmark/nudge.js';
import {
  BOOKMARK_SETTINGS_KEY,
  DEFAULT_BOOKMARK_SETTINGS,
  loadSettings,
  sanitizeSettings,
  type BookmarkSettings,
} from '../../src/bookmark/settings.js';
import { isSupportedHost, parseAmount } from '../../src/bookmark/stake.js';

let handle: BookmarkHandle | null = null;
let siteClicks: string[] = [];
const siteListener = (e: Event) => {
  const t = e.target as Element;
  if (t.id?.startsWith('tiltcheck-')) return; // our own overlays, not the site
  siteClicks.push((t.closest('button, a')?.textContent || '').trim());
};

function settingsWith(over: Partial<BookmarkSettings>): BookmarkSettings {
  return { ...DEFAULT_BOOKMARK_SETTINGS, nopeGames: [], nopeCategories: [], ...over };
}

function stakeGame(betAmount = '0.10'): { bet: HTMLButtonElement; half: HTMLButtonElement; dbl: HTMLButtonElement; max: HTMLButtonElement } {
  document.body.innerHTML = `
    <div data-testid="user-balance"><span class="numeric">100.00</span></div>
    <div class="game-sidebar">
      <label>Bet Amount <input data-testid="input-game-amount" value="${betAmount}"/></label>
      <button type="button">½</button><button type="button">2×</button><button type="button">Max</button>
      <button type="button" data-testid="bet-button">Bet</button>
    </div>`;
  const buttons = Array.from(document.querySelectorAll('button'));
  return { half: buttons[0], dbl: buttons[1], max: buttons[2], bet: buttons[3] };
}

function shadowText(id: string): string {
  const root = document.getElementById(id)?.shadowRoot;
  return Array.from(root?.children ?? [])
    .filter((n) => n.tagName !== 'STYLE')
    .map((n) => n.textContent)
    .join('');
}

function nudgeButton(label: string): HTMLButtonElement | undefined {
  const root = document.getElementById('tiltcheck-nudge-host')?.shadowRoot;
  return Array.from(root?.querySelectorAll('button') ?? []).find((b) => b.textContent === label);
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  siteClicks = [];
  document.addEventListener('click', siteListener);
  resetNudgesForTests();
  history.replaceState(null, '', '/casino/games/dice');
});

afterEach(() => {
  handle?.stop();
  handle = null;
  delete (window as unknown as Record<string, unknown>)[GLOBAL_KEY];
  document.removeEventListener('click', siteListener);
  document.body.innerHTML = '';
  resetNudgesForTests();
  vi.useRealTimers();
});

describe('loading', () => {
  it('shows the "TiltCheck is on" chip with the reload hint', () => {
    stakeGame();
    handle = runBookmark(window);
    expect(handle).not.toBeNull();
    const text = shadowText('tiltcheck-bookmark-chip');
    expect(text).toContain(COPY.chip);
    expect(text).toContain('Reload the page to turn it off');
  });

  it('a second tap does not load twice', () => {
    stakeGame();
    handle = runBookmark(window);
    const again = runBookmark(window);
    expect(again).toBe(handle);
    expect(document.querySelectorAll('#tiltcheck-bookmark-chip')).toHaveLength(1);
    expect(currentNudgeText()).toBe(COPY.already);
    // Still one listener: one bet click goes through exactly once.
    const { bet } = stakeGame();
    bet.click();
    expect(siteClicks).toEqual(['Bet']);
  });
});

describe('ClickCheck', () => {
  it('pauses bet clicks for 2s with a Paused chip, and never disables the button', () => {
    const { bet } = stakeGame();
    handle = runBookmark(window);
    bet.click();
    vi.advanceTimersByTime(1);
    expect(siteClicks).toEqual(['Bet']);
    expect(shadowText('tiltcheck-bookmark-pause')).toBe('Paused 2s');

    bet.click();
    expect(siteClicks).toEqual(['Bet']);
    expect(bet.disabled).toBe(false);

    vi.advanceTimersByTime(CLICKCHECK_PAUSE_MS + 50);
    expect(bet.disabled).toBe(false);
    bet.click();
    expect(siteClicks).toEqual(['Bet', 'Bet']);
  });

  it('never pauses bet-size controls (½, 2x, Max)', () => {
    const { bet, half, dbl, max } = stakeGame();
    handle = runBookmark(window);
    bet.click();
    vi.advanceTimersByTime(1);
    half.click();
    dbl.click();
    max.click();
    expect(siteClicks).toEqual(['Bet', '½', '2×', 'Max']);
  });

  it('off means off', () => {
    localStorage.setItem(BOOKMARK_SETTINGS_KEY, JSON.stringify(settingsWith({ clickCheck: false })));
    const { bet } = stakeGame();
    handle = runBookmark(window);
    bet.click();
    vi.advanceTimersByTime(1);
    bet.click();
    expect(siteClicks).toEqual(['Bet', 'Bet']);
    expect(handle!.pausedUntil()).toBe(0);
  });
});

describe('mash ladder (#782)', () => {
  it('nudges on the first mash and ends in Touch Grass, ignoring bet-size clicks', () => {
    localStorage.setItem(BOOKMARK_SETTINGS_KEY, JSON.stringify(settingsWith({ clickCheck: false, sneakyBet: false })));
    const { bet, dbl } = stakeGame();
    handle = runBookmark(window);
    for (let i = 0; i < 20; i++) dbl.click();
    expect(currentNudgeText()).toBeNull();

    const mash = () => {
      for (let i = 0; i < 6; i++) {
        bet.click();
        vi.advanceTimersByTime(100);
      }
    };
    mash();
    expect(currentNudgeText()).toBe('Slow your clicks.');
    vi.advanceTimersByTime(6_000);
    mash();
    vi.advanceTimersByTime(6_000);
    mash();
    expect(handle!.touchGrassUntil()).toBeGreaterThan(Date.now());
    expect(shadowText('tiltcheck-bookmark-grass')).toContain(COPY.touchGrass);

    const before = siteClicks.length;
    bet.click();
    expect(siteClicks.length).toBe(before);
    vi.advanceTimersByTime(TOUCH_GRASS_MS + 500);
    expect(document.getElementById('tiltcheck-bookmark-grass')).toBeNull();
    bet.click();
    expect(siteClicks.length).toBe(before + 1);
  });
});

describe('Sneaky Bet Alert', () => {
  it('stops a bet over the line until confirmed', () => {
    const { bet } = stakeGame('5.00');
    handle = runBookmark(window);
    bet.click();
    expect(siteClicks).toEqual([]);
    expect(currentNudgeText()).toBe(COPY.sneaky('5.00', '0.5'));
    nudgeButton('Bet it anyway')!.click();
    bet.click();
    expect(siteClicks).toEqual(['Bet']);
  });

  it('lets bets at or under the line through', () => {
    const { bet } = stakeGame('0.50');
    handle = runBookmark(window);
    bet.click();
    expect(siteClicks).toEqual(['Bet']);
  });
});

describe('Keep the Win', () => {
  it('blocks cancel on a pending withdrawal', () => {
    // Spaces between cells matter: the shared matcher reads textContent. React output with no
    // whitespace between cells would miss this generic "Cancel" case (known gap, see PR notes).
    document.body.innerHTML = `<table><tr><td>Withdrawal</td> <td>Pending</td> <td><button>Cancel</button></td></tr></table>
      <button data-testid="cancel-withdrawal">Cancel withdrawal</button>`;
    handle = runBookmark(window);
    for (const b of Array.from(document.querySelectorAll('button'))) b.click();
    expect(siteClicks).toEqual([]);
    expect(currentNudgeText()).toBe(COPY.keepTheWin);
  });

  it('leaves ordinary Cancel buttons alone', () => {
    document.body.innerHTML = '<div class="modal"><button>Cancel</button></div>';
    handle = runBookmark(window);
    document.querySelector('button')!.click();
    expect(siteClicks).toEqual(['Cancel']);
  });
});

describe('Nope List', () => {
  const lobby = `
    <a href="/casino/games/mines"><img alt="Mines"/></a>
    <a href="/casino/games/dice"><img alt="Dice"/></a>
    <a href="/casino/games/gates-of-olympus"><img alt="Gates of Olympus"/></a>`;

  it('blocks tiles for chosen game types and titles only', () => {
    localStorage.setItem(
      BOOKMARK_SETTINGS_KEY,
      JSON.stringify(settingsWith({ nopeList: true, nopeCategories: ['chicken_mines'], nopeGames: ['gates of olympus'] })),
    );
    history.replaceState(null, '', '/casino/home');
    document.body.innerHTML = lobby;
    handle = runBookmark(window);
    const links = Array.from(document.querySelectorAll('a'));
    links.forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));
    links.forEach((a) => a.querySelector('img')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
    expect(siteClicks).toEqual(['']); // only Dice reached the site
    expect(currentNudgeText()).toBe(COPY.nopeClick('gates of olympus'));
  });

  it('covers a blocked game page, and "Play it anyway" lifts it for that page', () => {
    localStorage.setItem(BOOKMARK_SETTINGS_KEY, JSON.stringify(settingsWith({ nopeList: true, nopeCategories: ['chicken_mines'] })));
    history.replaceState(null, '', '/casino/games/mines');
    handle = runBookmark(window);
    expect(shadowText('tiltcheck-bookmark-nope')).toContain(COPY.nopePage('Chicken / Mines'));
    const root = document.getElementById('tiltcheck-bookmark-nope')!.shadowRoot!;
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent === 'Play it anyway')!.click();
    vi.advanceTimersByTime(1_000);
    expect(document.getElementById('tiltcheck-bookmark-nope')).toBeNull();
  });

  it('does nothing while switched off', () => {
    history.replaceState(null, '', '/casino/games/mines');
    handle = runBookmark(window);
    expect(document.getElementById('tiltcheck-bookmark-nope')).toBeNull();
  });
});

describe('Win Skim', () => {
  it('prompts to vault a cut after a win that follows a bet', () => {
    const { bet } = stakeGame();
    handle = runBookmark(window);
    bet.click();
    (document.querySelector('.numeric') as HTMLElement).textContent = '180.00';
    vi.advanceTimersByTime(1_600);
    expect(currentNudgeText()).toBe(COPY.winSkim('80.00', '40.00', 50));
  });

  it('ignores a balance jump with no bet before it (a deposit)', () => {
    stakeGame();
    handle = runBookmark(window);
    (document.querySelector('.numeric') as HTMLElement).textContent = '500.00';
    vi.advanceTimersByTime(1_600);
    expect(currentNudgeText()).toBeNull();
  });
});

describe('settings', () => {
  it('saves from the panel into localStorage and applies right away', () => {
    const { bet } = stakeGame();
    handle = runBookmark(window);
    handle!.openSettings();
    const root = document.getElementById('tiltcheck-bookmark-settings')!.shadowRoot!;
    (root.querySelector('input[name="clickCheck"]') as HTMLInputElement).checked = false;
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent === 'Save')!.click();
    expect(loadSettings().clickCheck).toBe(false);
    expect(document.getElementById('tiltcheck-bookmark-settings')).toBeNull();
    bet.click();
    vi.advanceTimersByTime(1);
    bet.click();
    expect(siteClicks).toEqual(['Bet', 'Bet']);
  });

  it('sanitizes junk', () => {
    const s = sanitizeSettings({ winSkimPercent: 900, sneakyBetThreshold: 'x', nopeCategories: ['slots', 'nope'], nopeGames: 'a, Plinko ,plinko' });
    expect(s.winSkimPercent).toBe(100);
    expect(s.sneakyBetThreshold).toBe(DEFAULT_BOOKMARK_SETTINGS.sneakyBetThreshold);
    expect(s.nopeCategories).toEqual(['slots']);
    expect(s.nopeGames).toEqual(['plinko']);
  });
});

describe('Stake helpers', () => {
  it('knows its hosts', () => {
    expect(isSupportedHost('stake.com')).toBe(true);
    expect(isSupportedHost('www.stake.us')).toBe(true);
    expect(isSupportedHost('notstake.com')).toBe(false);
    expect(isSupportedHost('stake.com.evil.io')).toBe(false);
  });

  it('parses amounts', () => {
    expect(parseAmount('1,234.56')).toBe(1234.56);
    expect(parseAmount('1.234,56')).toBe(1234.56);
    expect(parseAmount('$0.10')).toBe(0.1);
    expect(parseAmount('0.00012345 BTC')).toBe(0.00012345);
    expect(parseAmount('1 to 2')).toBeNull();
  });
});
