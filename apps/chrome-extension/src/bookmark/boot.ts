// Copyright (c) 2026 Jamie Vargas. All rights reserved.
/**
 * Bookmark start-up. Runs once per tap.
 *  - Not Stake / Stake.us: one short line, nothing else.
 *  - Already loaded in this tab: say so, do not load twice.
 */

import { installBookmark, COPY, type BookmarkHandle } from './app.js';
import { showNudge } from './nudge.js';
import { isSupportedHost } from './stake.js';

export const GLOBAL_KEY = '__tiltcheckBookmark';

type Win = Window & { [GLOBAL_KEY]?: BookmarkHandle | 'loading' };

export function runBookmark(win: Window = window): BookmarkHandle | null {
  const w = win as Win;
  const existing = w[GLOBAL_KEY];
  if (existing) {
    if (existing !== 'loading') existing.poke();
    return existing === 'loading' ? null : existing;
  }
  if (!isSupportedHost(win.location.hostname)) {
    showNudge({ text: COPY.unsupported, level: 'soft', durationMs: 5_000 }, win.document);
    return null;
  }
  w[GLOBAL_KEY] = 'loading';
  try {
    const handle = installBookmark(win);
    w[GLOBAL_KEY] = handle;
    return handle;
  } catch (err) {
    delete w[GLOBAL_KEY];
    throw err;
  }
}
