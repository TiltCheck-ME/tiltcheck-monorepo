// Copyright (c) 2026 Jamie Vargas. All rights reserved.
/**
 * @vitest-environment jsdom
 * @vitest-environment-options {"url": "https://example.com/"}
 */
import { describe, expect, it } from 'vitest';
import { runBookmark } from '../../src/bookmark/boot.js';
import { COPY } from '../../src/bookmark/app.js';
import { currentNudgeText } from '../../src/bookmark/nudge.js';

describe('unsupported site', () => {
  it('shows one short line and loads nothing', () => {
    expect(runBookmark(window)).toBeNull();
    expect(currentNudgeText()).toBe(COPY.unsupported);
    expect(document.getElementById('tiltcheck-bookmark-chip')).toBeNull();
    expect((window as unknown as Record<string, unknown>).__tiltcheckBookmark).toBeUndefined();
  });
});
