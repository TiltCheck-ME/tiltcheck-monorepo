// © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-11-30

import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  GameManager,
  PUBLIC_DAD_GAME_TYPE,
} from '../src/game-manager.js';

const managers: GameManager[] = [];

async function manager(): Promise<GameManager> {
  const dir = await mkdtemp(path.join(tmpdir(), 'arena-lobby-'));
  const created = new GameManager({ stateFilePath: path.join(dir, 'state.json') });
  managers.push(created);
  return created;
}

describe('lobby create', () => {
  afterEach(async () => {
    while (managers.length > 0) {
      const current = managers.pop();
      if (!current) continue;
      for (const game of current.getActiveGames()) {
        await current.forceEndGame(game.id);
      }
    }
  });

  it('starts a real DA&D table when the lobby posts the public card-game label', async () => {
    const games = await manager();
    const created = await games.createGame('host-public', 'Host', PUBLIC_DAD_GAME_TYPE, {
      maxPlayers: 6,
      platform: 'web',
    });

    expect(created.type).toBe('dad');
    expect(created.playerCount).toBe(1);

    const state = games.getGameState(created.id, 'host-public');
    expect(state).toBeTruthy();
    expect(state.type).toBe(PUBLIC_DAD_GAME_TYPE);
    expect(state.players).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'host-public', username: 'Host' })]),
    );
  });

  it('still starts a table when the caller already uses dad', async () => {
    const games = await manager();
    const created = await games.createGame('host-dad', 'Host', 'dad', { maxPlayers: 4 });
    const state = games.getGameState(created.id, 'host-dad');
    expect(created.type).toBe('dad');
    expect(state?.type).toBe(PUBLIC_DAD_GAME_TYPE);
  });

  it('refuses to start a table that has only the host', async () => {
    const games = await manager();
    const created = await games.createGame('solo-host', 'Solo', 'dad', { maxPlayers: 6 });

    await expect(games.startGame(created.id)).rejects.toThrow(/second player is required/);
    expect(games.getGame(created.id)?.status).toBe('waiting');
  });

  it('rejects poker and unknown labels before storing a lobby', async () => {
    const games = await manager();
    await expect(games.createGame('host-poker', 'Host', 'poker' as 'dad')).rejects.toThrow(
      /disabled/,
    );
    await expect(games.createGame('host-nope', 'Host', 'slots' as 'dad')).rejects.toThrow(
      /Degens Against Decency/,
    );
    expect(games.getActiveGames()).toHaveLength(0);
  });

  it('rebuilds a table from a snapshot that stored the public label', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'arena-restore-'));
    const stateFilePath = path.join(dir, 'state.json');
    const lobbyId = 'restored-lobby';
    await writeFile(
      stateFilePath,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        games: [
          {
            id: lobbyId,
            type: PUBLIC_DAD_GAME_TYPE,
            platform: 'web',
            status: 'waiting',
            hostId: 'host-restore',
            hostUsername: 'Restored',
            playerCount: 1,
            maxPlayers: 6,
            isPrivate: false,
            createdAt: Date.now(),
          },
        ],
        playerGames: [{ userId: 'host-restore', gameId: lobbyId }],
        playerProfiles: [{ userId: 'host-restore', username: 'Restored' }],
        dadStates: [],
      }),
      'utf8',
    );

    const games = new GameManager({ stateFilePath });
    managers.push(games);
    await games.initialize();

    expect(games.getGame(lobbyId)?.type).toBe('dad');
    const state = games.getGameState(lobbyId, 'host-restore');
    expect(state?.type).toBe(PUBLIC_DAD_GAME_TYPE);
    expect(state?.players).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'host-restore' })]),
    );
  });
});
