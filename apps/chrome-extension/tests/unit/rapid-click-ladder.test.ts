/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-17 */
/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  classifyClick,
  createRapidClickLadder,
  isBetSizeControl,
  isClickHeavyGamePath,
  ROUND_BURST_COUNT,
  STANDARD_BURST_COUNT,
  STRIKE_COOLDOWN_MS,
} from '../../src/rapid-click-ladder.js';

function button(text: string, attrs: Record<string, string> = {}): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = text;
  for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
  document.body.appendChild(b);
  return b;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('what counts as a mash click', () => {
  it('knows the click-heavy originals', () => {
    expect(isClickHeavyGamePath('/casino/games/chicken')).toBe(true);
    expect(isClickHeavyGamePath('/casino/games/mines')).toBe(true);
    expect(isClickHeavyGamePath('/casino/games/keno')).toBe(true);
    expect(isClickHeavyGamePath('/casino/games/dice')).toBe(false);
    expect(isClickHeavyGamePath('/casino/games/minesweeper-slot')).toBe(false);
  });

  it('never counts bet-size controls', () => {
    for (const label of ['+', '-', '\u00bd', '1/2', '2x', 'x2', 'Max', 'Min', 'Manual', 'Auto']) {
      expect(isBetSizeControl(button(label, { class: 'bet-btn' }))).toBe(true);
    }
    expect(isBetSizeControl(button('', { 'data-test': 'amount-double' }))).toBe(true);
    const input = document.createElement('input');
    document.body.appendChild(input);
    expect(isBetSizeControl(input)).toBe(true);
    const panel = document.createElement('div');
    panel.setAttribute('data-test', 'autobet-settings');
    const inner = document.createElement('button');
    inner.textContent = 'Start Autobet';
    panel.appendChild(inner);
    document.body.appendChild(panel);
    expect(classifyClick(inner, '/casino/games/dice')).toBe('ignore');
  });

  it('counts Bet on standard games, ignores random buttons and Cashout', () => {
    expect(classifyClick(button('Bet', { 'data-test': 'bet-button' }), '/casino/games/dice')).toBe('bet');
    expect(classifyClick(button('Chat'), '/casino/games/dice')).toBe('ignore');
    expect(classifyClick(button('Cashout', { 'data-test': 'bet-button' }), '/casino/games/dice')).toBe('ignore');
  });

  it('counts only round starts on click-heavy originals', () => {
    const path = '/casino/games/chicken';
    expect(classifyClick(button('Bet', { 'data-test': 'bet-button' }), path)).toBe('round');
    expect(classifyClick(button('Go'), path)).toBe('ignore');
    expect(classifyClick(button('', { 'data-test': 'mines-tile-3' }), path)).toBe('ignore');
    expect(classifyClick(button('Cashout'), path)).toBe('ignore');
  });
});

describe('ladder', () => {
  it('rounds: under the burst count never strikes', () => {
    const ladder = createRapidClickLadder({ getPathname: () => '/casino/games/mines' });
    const bet = button('Bet', { 'data-test': 'bet-button' });
    let t = 0;
    for (let i = 0; i < ROUND_BURST_COUNT - 1; i++) {
      expect(ladder.record(bet, (t += 1_500)).action).toBe('none');
    }
    expect(ladder.record(bet, (t += 1_500)).action).toBe('nudge');
  });

  it('default locks on strike 3, casual on 4, hard stops on 2', () => {
    const run = (preset: string) => {
      const ladder = createRapidClickLadder({ getPreset: () => preset, getPathname: () => '/slots/x' });
      const spin = button('Spin', { class: 'spin-button' });
      let t = 0;
      for (let strike = 1; strike <= 5; strike++) {
        let last = ladder.record(spin, (t += 100));
        for (let i = 1; i < STANDARD_BURST_COUNT; i++) last = ladder.record(spin, (t += 100));
        if (last.action === 'lock') return strike;
        t += STRIKE_COOLDOWN_MS + 1;
      }
      return -1;
    };
    expect(run('bag_securer')).toBe(3);
    expect(run('casual')).toBe(4);
    expect(run('hard_lockdown')).toBe(2);
    expect(run('unknown')).toBe(3);
  });
});
