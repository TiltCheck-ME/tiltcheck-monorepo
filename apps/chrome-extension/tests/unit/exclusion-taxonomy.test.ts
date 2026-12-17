/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-17 */
import { describe, expect, it } from 'vitest';
import { matchExclusion } from '../../src/exclusion-taxonomy.js';

describe('exclusion taxonomy', () => {
  it('does not block anything until the user lists it', () => {
    expect(matchExclusion('/casino/games/chicken-road', [], [])).toBeNull();
    expect(matchExclusion('/casino/slots/sweet-bonanza', [], ['chicken_mines'])).toBeNull();
  });

  it('blocks chicken URLs when the chicken category is armed, and leaves slots alone', () => {
    expect(matchExclusion('/casino/games/chicken-road', [], ['chicken_mines'])).toEqual({
      kind: 'category',
      value: 'chicken_mines',
    });
    expect(matchExclusion('/casino/slots/sweet-bonanza', [], ['chicken_mines'])).toBeNull();
    expect(matchExclusion('/casino/slots/sweet-bonanza', [], ['slots'])).toEqual({
      kind: 'category',
      value: 'slots',
    });
  });

  it('matches a single game slug from user config', () => {
    expect(matchExclusion('/casino/games/le-vampire', ['le-vampire'], [])).toEqual({
      kind: 'slug',
      value: 'le-vampire',
    });
    expect(matchExclusion('/casino/games/le-vampire', ['plinko'], [])).toBeNull();
  });
});

describe('exclusion taxonomy: word boundaries', () => {
  it('matches whole tokens, not substrings', () => {
    expect(matchExclusion('/casino/games/mines', [], ['chicken_mines'])?.value).toBe('chicken_mines');
    expect(matchExclusion('Mines Ultra', [], ['chicken_mines'])?.value).toBe('chicken_mines');
    expect(matchExclusion('who determines the edge', [], ['chicken_mines'])).toBeNull();
    expect(matchExclusion('/casino/games/dice', [], ['chicken_mines'])).toBeNull();
    expect(matchExclusion('stable diffusion promo', [], ['table_games'])).toBeNull();
    expect(matchExclusion('/casino/group/table-games', [], ['table_games'])?.value).toBe('table_games');
    expect(matchExclusion('slotted banner', [], ['slots'])).toBeNull();
    expect(matchExclusion('/casino/group/slots', [], ['slots'])?.value).toBe('slots');
    expect(matchExclusion('/casino/games/crashing-waves-promo', [], ['crash'])).toBeNull();
  });

  it('matches user slugs on token edges', () => {
    expect(matchExclusion('/casino/games/plinko', ['plinko'], [])?.value).toBe('plinko');
    expect(matchExclusion('/casino/games/plinkoxtreme', ['plinko'], [])).toBeNull();
    expect(matchExclusion('/casino/games/sweet-bonanza-1000', ['sweet-bonanza'], [])?.value).toBe('sweet-bonanza');
  });
});
