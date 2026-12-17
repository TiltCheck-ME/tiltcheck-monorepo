/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-17 */
/**
 * @vitest-environment jsdom
 *
 * Regression: "Chicken / Mines" alone redacted every Stake Originals tile.
 * Fixtures mimic the Stake lobby (row container + per-tile links to /casino/games/<slug>)
 * and a nuts.gg / Bink-style grid (li tiles with data attributes).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TILTCHECK_BLOCKED_CATEGORIES_KEY,
  TILTCHECK_BLOCKED_GAMES_KEY,
  TILTCHECK_GAME_BLOCK_OPT_IN_KEY,
} from '../../src/pro/blocked-games-options.js';

function stubChromeStorage(payload: Record<string, unknown>) {
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: vi.fn(async (keys?: string | string[]) => {
          if (!keys) return { ...payload };
          const keyList = typeof keys === 'string' ? [keys] : keys;
          return Object.fromEntries(keyList.map((k) => [k, payload[k] ?? null]));
        }),
        set: vi.fn(async () => undefined),
      },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
}

const STAKE_ORIGINALS = ['dice', 'plinko', 'mines', 'chicken', 'limbo', 'crash', 'keno'];

function stakeTile(slug: string): string {
  const name = slug.charAt(0).toUpperCase() + slug.slice(1);
  return `
    <div class="slide" data-testid="game-tile-wrapper">
      <a href="/casino/games/${slug}" class="link game-card" data-testid="game-card">
        <img alt="${name}" src="https://cdn.example/${slug}.jpg" />
        <span class="game-name">${name}</span>
        <span class="provider">Stake Originals</span>
      </a>
      <button type="button" data-testid="favourite-button" aria-label="Add to favourites"></button>
    </div>`;
}

function stakeLobby(): string {
  return `
    <section data-testid="game-group-stake-originals">
      <h2><a href="/casino/group/stake-originals">Stake Originals</a></h2>
      <div class="slider" data-testid="game-carousel">
        <ul class="tiles">
          <li class="carousel-row">
            ${STAKE_ORIGINALS.map(stakeTile).join('')}
          </li>
        </ul>
        <button type="button" data-testid="game-carousel-next" aria-label="Next">›</button>
      </div>
    </section>`;
}

function binkGrid(): string {
  return `
    <ul class="games-grid">
      <li data-game="dice" data-game-name="Dice"><img alt="Dice" /><span>Dice</span></li>
      <li data-game="mines" data-game-name="Mines"><img alt="Mines" /><span>Mines</span></li>
      <li data-game="plinko" data-game-name="Plinko"><img alt="Plinko" /><span>Plinko</span></li>
      <li data-game="limbo" data-game-name="Limbo"><img alt="Limbo" /><span>Limbo</span></li>
      <li data-game="chicken-cross" data-game-name="Chicken Cross"><img alt="Chicken Cross" /><span>Chicken Cross</span></li>
    </ul>`;
}

async function armChickenMines() {
  stubChromeStorage({
    [TILTCHECK_BLOCKED_GAMES_KEY]: [],
    [TILTCHECK_BLOCKED_CATEGORIES_KEY]: ['chicken_mines'],
    [TILTCHECK_GAME_BLOCK_OPT_IN_KEY]: true,
  });
  const { LocalGameBlocker } = await import('../../src/pro/local-game-blocker.ts');
  return new LocalGameBlocker();
}

describe('Stake Originals row with only Chicken / Mines armed', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
    window.history.pushState({}, '', '/casino/home');
  });

  it('redacts only the Mines and Chicken tiles', async () => {
    document.body.innerHTML = stakeLobby();
    const blocker = await armChickenMines();
    await blocker.init();

    for (const slug of ['dice', 'plinko', 'limbo', 'crash', 'keno']) {
      const link = document.querySelector(`a[href="/casino/games/${slug}"]`);
      expect(link, `${slug} link should survive`).toBeTruthy();
      expect(link?.getAttribute('data-tiltcheck-local-blocked'), slug).toBeNull();
    }
    const blocked = [...document.querySelectorAll('a[data-tiltcheck-local-blocked]')];
    expect(blocked).toHaveLength(2);
    expect(blocked.every((a) => a.getAttribute('data-tiltcheck-local-blocked') === 'chicken_mines')).toBe(true);

    // The row, carousel, and section stay intact.
    expect(document.querySelector('[data-testid="game-carousel"]')?.getAttribute('data-tiltcheck-local-blocked')).toBeNull();
    expect(document.querySelector('section')?.getAttribute('data-tiltcheck-local-blocked')).toBeNull();
    expect(document.querySelector('li.carousel-row')?.getAttribute('data-tiltcheck-local-blocked')).toBeNull();
    expect(document.querySelector('a[href="/casino/group/stake-originals"]')).toBeTruthy();
    blocker.destroy();
  });

  it('lets clicks through on Dice but swallows Mines', async () => {
    document.body.innerHTML = stakeLobby();
    const blocker = await armChickenMines();
    await blocker.init();

    const diceImg = document.querySelector('a[href="/casino/games/dice"] img') as HTMLElement;
    const diceClick = new MouseEvent('click', { bubbles: true, cancelable: true });
    diceImg.dispatchEvent(diceClick);
    expect(diceClick.defaultPrevented).toBe(false);

    const nextBtn = document.querySelector('[data-testid="game-carousel-next"]') as HTMLElement;
    const nextClick = new MouseEvent('click', { bubbles: true, cancelable: true });
    nextBtn.dispatchEvent(nextClick);
    expect(nextClick.defaultPrevented).toBe(false);

    // Mines is already redacted; a click on what is left of it is swallowed.
    const mines = document.querySelector('a[data-tiltcheck-local-blocked="chicken_mines"]') as HTMLElement;
    const minesClick = new MouseEvent('click', { bubbles: true, cancelable: true });
    mines.dispatchEvent(minesClick);
    expect(minesClick.defaultPrevented).toBe(true);
    blocker.destroy();
  });

  it('does not block the Stake Originals group page itself', async () => {
    window.history.pushState({}, '', '/casino/group/stake-originals');
    document.body.innerHTML = stakeLobby();
    const blocker = await armChickenMines();
    await blocker.init();
    expect(document.getElementById('tiltcheck-local-game-block-overlay')).toBeNull();
    blocker.destroy();
  });

  it('still blocks the Mines game page by URL', async () => {
    window.history.pushState({}, '', '/casino/games/mines');
    const blocker = await armChickenMines();
    await blocker.init();
    expect(document.getElementById('tiltcheck-local-game-block-overlay')).toBeTruthy();
    blocker.destroy();
  });

  it('nuts.gg / Bink-style grid: only Mines and Chicken Cross go', async () => {
    document.body.innerHTML = binkGrid();
    const blocker = await armChickenMines();
    await blocker.init();
    const blocked = [...document.querySelectorAll('li[data-tiltcheck-local-blocked]')].map((li) =>
      li.getAttribute('data-game'),
    );
    expect(blocked.sort()).toEqual(['chicken-cross', 'mines']);
    expect(document.querySelector('ul.games-grid')?.getAttribute('data-tiltcheck-local-blocked')).toBeNull();
    blocker.destroy();
  });

  it('a tile that links the same game twice is still one tile', async () => {
    document.body.innerHTML = `
      <div class="row">
        <div class="tile"><a href="/casino/games/mines"><img alt="Mines" /></a><a href="/casino/games/mines?tab=info">Mines</a></div>
        <div class="tile"><a href="/casino/games/dice"><img alt="Dice" /></a><a href="/casino/games/dice?tab=info">Dice</a></div>
      </div>`;
    const blocker = await armChickenMines();
    await blocker.init();
    expect(document.querySelectorAll('a[href^="/casino/games/dice"]')).toHaveLength(2);
    expect(document.querySelectorAll('a[href^="/casino/games/mines"]')).toHaveLength(0);
    expect(document.querySelector('.row')?.getAttribute('data-tiltcheck-local-blocked')).toBeNull();
    blocker.destroy();
  });
});
