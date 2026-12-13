// © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-02

import { rm } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eventRouter } from '@tiltcheck/event-router';
import { TRIVIA_QUESTION_BANK } from '@tiltcheck/shared';
import { triviaManager } from '../src/trivia-manager.js';

const TEST_STATE_FILE = path.resolve(process.cwd(), 'data/trivia-manager.test-state.json');

async function settleFakeIo(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
  await new Promise((resolve) => process.nextTick(resolve));
}

async function waitForRoundArmed(savedBeforeStart: number | null): Promise<void> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await settleFakeIo();
    const savedAt = (await triviaManager.getPersistenceStatus()).stats.lastSavedAt;
    const endsAt = triviaManager.getLiveState()?.endsAt;
    if (endsAt != null && savedAt !== savedBeforeStart) return;
  }
  throw new Error('trivia round did not arm its reveal timer');
}

describe('triviaManager', () => {
  beforeEach(async () => {
    await rm(TEST_STATE_FILE, { force: true });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-18T00:00:00.000Z'));
    vi.spyOn(Math, 'random').mockReturnValue(0.999999);
    vi.spyOn(eventRouter, 'publish').mockImplementation(() => undefined);
    await triviaManager.initialize({ stateFilePath: TEST_STATE_FILE, fileOnly: true });
  });

  afterEach(async () => {
    await triviaManager.endGame();
    await rm(TEST_STATE_FILE, { force: true });
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('scores normalized answer keys against the live round question', async () => {
    await triviaManager.scheduleGame({
      category: 'casino',
      totalRounds: 1,
      startTime: Date.now() + 1_000,
    });

    const joinedGame = triviaManager.getLiveState();
    expect(joinedGame).not.toBeNull();
    expect((await triviaManager.joinGame('user-1', 'Alice', joinedGame!.gameId)).success).toBe(true);

    await vi.advanceTimersByTimeAsync(1_000);

    const liveRound = triviaManager.getLiveState();
    expect(liveRound?.currentQuestion?.id).toBeTruthy();

    await expect(triviaManager.submitAnswer('user-1', liveRound!.currentQuestion!.id, 'A')).resolves.toEqual({
      success: true,
      message: 'Answer accepted.',
    });

    await vi.advanceTimersByTimeAsync(20_000);
    await vi.runAllTimersAsync();

    const audit = triviaManager.getAuditSnapshot();
    expect(audit.recentAuditEvents.some((event) => event.type === 'answer.submitted')).toBe(true);
  });

  it('rejects stale question submissions', async () => {
    await triviaManager.scheduleGame({
      category: 'casino',
      totalRounds: 1,
      startTime: Date.now() + 1_000,
    });

    const game = triviaManager.getLiveState();
    expect(game).not.toBeNull();
    await triviaManager.joinGame('user-1', 'Alice', game!.gameId);

    await vi.advanceTimersByTimeAsync(1_000);

    await expect(triviaManager.submitAnswer('user-1', 'wrong-question-id', 'A')).resolves.toEqual({
      success: false,
      message: 'Round already moved.',
    });
  });

  it('expires shield protection after the round it was armed for', async () => {
    await triviaManager.scheduleGame({
      category: 'casino',
      totalRounds: 2,
      startTime: Date.now() + 1_000,
    });

    const game = triviaManager.getLiveState();
    expect(game).not.toBeNull();
    await triviaManager.joinGame('user-1', 'Alice', game!.gameId);

    await vi.advanceTimersByTimeAsync(1_000);

    const roundOne = triviaManager.getLiveState();
    expect(roundOne?.currentQuestion?.id).toBeTruthy();

    await expect(triviaManager.requestShield('user-1', game!.gameId, roundOne!.currentQuestion!.id)).resolves.toEqual({
      success: true,
      message: 'Shield activated — you are protected for this round.',
      eliminated: [],
    });

    expect((await triviaManager.submitAnswer('user-1', roundOne!.currentQuestion!.id, 'A')).success).toBe(true);

    await vi.advanceTimersByTimeAsync(20_000);
    await vi.runAllTimersAsync();

    const roundTwo = triviaManager.getLiveState();
    expect(roundTwo?.currentQuestion?.id).toBeTruthy();
    expect(roundTwo?.currentQuestion?.id).not.toBe(roundOne?.currentQuestion?.id);

    await vi.advanceTimersByTimeAsync(20_000);

    const reinstatedCalls = vi.mocked(eventRouter.publish).mock.calls.filter(([type]) => type === 'trivia.player.reinstated');
    expect(reinstatedCalls).toHaveLength(0);
  });

  it('blocks shield activation after the player already answered the round', async () => {
    await triviaManager.scheduleGame({
      category: 'casino',
      totalRounds: 1,
      startTime: Date.now() + 1_000,
    });

    const game = triviaManager.getLiveState();
    expect(game).not.toBeNull();
    await triviaManager.joinGame('user-1', 'Alice', game!.gameId);

    await vi.advanceTimersByTimeAsync(1_000);

    const liveRound = triviaManager.getLiveState();
    expect(liveRound?.currentQuestion?.id).toBeTruthy();
    expect((await triviaManager.submitAnswer('user-1', liveRound!.currentQuestion!.id, 'A')).success).toBe(true);

    await expect(triviaManager.requestShield('user-1', game!.gameId, liveRound!.currentQuestion!.id)).resolves.toEqual({
      success: false,
      message: 'Shield must be activated before answering.',
    });
  });

  it('records durable audit data and recent results for completed trivia games', async () => {
    await triviaManager.scheduleGame({
      category: 'casino',
      totalRounds: 1,
      startTime: Date.now() + 1_000,
    });

    const game = triviaManager.getLiveState();
    expect(game).not.toBeNull();
    await triviaManager.joinGame('user-1', 'Alice', game!.gameId);

    await vi.advanceTimersByTimeAsync(1_000);

    const liveRound = triviaManager.getLiveState();
    await triviaManager.submitAnswer('user-1', liveRound!.currentQuestion!.id, 'A');
    await vi.advanceTimersByTimeAsync(20_000);
    await vi.advanceTimersByTimeAsync(5_000);

    const persistence = await triviaManager.getPersistenceStatus();
    const audit = triviaManager.getAuditSnapshot();

    expect(persistence.snapshotExists).toBe(true);
    expect(audit.recentAuditEvents.some((event) => event.type === 'answer.submitted')).toBe(true);
  });

  it('lets an eliminated player chase a single buy-back into the next round', async () => {
    await triviaManager.scheduleGame({
      category: 'casino',
      totalRounds: 2,
      startTime: Date.now() + 1_000,
    });

    const game = triviaManager.getLiveState();
    expect(game).not.toBeNull();
    await triviaManager.joinGame('user-1', 'Alice', game!.gameId);

    const savedBeforeStart = (await triviaManager.getPersistenceStatus()).stats.lastSavedAt;
    await vi.advanceTimersByTimeAsync(1_000);
    // The round marks itself active before the snapshot write finishes. Wait for
    // that write so the reveal timer exists before the 20s advance. A slow CI
    // disk otherwise spends the 20s before the timer is armed, and the player
    // never gets eliminated. Do not run the 5s next-round timer after that.
    await waitForRoundArmed(savedBeforeStart);

    const liveRound = triviaManager.getLiveState();
    const liveQuestion = liveRound!.currentQuestion!;
    const bankQuestion = TRIVIA_QUESTION_BANK.casino.find((question) => question.id === liveQuestion.id);
    expect(bankQuestion).toBeTruthy();
    const wrongKey = (['A', 'B', 'C', 'D'] as const).find((key) => key !== bankQuestion!.answer);
    expect(wrongKey).toBeTruthy();

    await expect(triviaManager.submitAnswer('user-1', liveQuestion.id, wrongKey!)).resolves.toEqual({
      success: true,
      message: 'Answer accepted.',
    });

    await vi.advanceTimersByTimeAsync(20_000);
    let eliminated = false;
    for (let attempt = 0; attempt < 40 && !eliminated; attempt += 1) {
      await settleFakeIo();
      eliminated = triviaManager.getLiveState()?.players.find((player) => player.userId === 'user-1')?.eliminated === true;
    }
    expect(eliminated).toBe(true);

    await expect(triviaManager.processBuyBack('user-1', game!.gameId)).resolves.toEqual({
      success: true,
      message: 'Buy-back processed. You are back in the game.',
    });

    expect(triviaManager.getLiveState()?.players.find((player) => player.userId === 'user-1')?.eliminated).toBe(false);
    expect(triviaManager.getLiveState()?.players.find((player) => player.userId === 'user-1')?.buyBackUsed).toBe(true);
  });

  it('blocks mid-round joins from answering the in-flight question', async () => {
    await triviaManager.scheduleGame({
      category: 'casino',
      totalRounds: 1,
      startTime: Date.now() + 1_000,
    });

    const game = triviaManager.getLiveState();
    expect(game).not.toBeNull();

    await vi.advanceTimersByTimeAsync(1_000);

    const live = triviaManager.getLiveState();
    const q = live!.currentQuestion!;
    await triviaManager.joinGame('late-user', 'Late', game!.gameId);

    await expect(triviaManager.submitAnswer('late-user', q.id, 'A')).resolves.toEqual({
      success: false,
      message: 'Late join: wait for the next question.',
    });
  });

  it('rejects answers when client timestamp is far from server time', async () => {
    await triviaManager.scheduleGame({
      category: 'casino',
      totalRounds: 1,
      startTime: Date.now() + 1_000,
    });

    const game = triviaManager.getLiveState();
    expect(game).not.toBeNull();
    await triviaManager.joinGame('user-1', 'Alice', game!.gameId);

    await vi.advanceTimersByTimeAsync(1_000);

    const liveRound = triviaManager.getLiveState();
    const skewedTs = Date.now() + 200_000;
    await expect(
      triviaManager.submitAnswer('user-1', liveRound!.currentQuestion!.id, 'A', skewedTs),
    ).resolves.toEqual({
      success: false,
      message: 'Answer timestamp rejected (clock skew).',
    });
  });
});
