// Copyright (c) 2026 Jamie Vargas. All rights reserved.
// Copied verbatim from draft PR #782 (fix/ext-rapid-click-ladder: src/nudge-toast.ts). Once #782 lands,
// import '../nudge-toast.js' and delete this file.
/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-17 */
/**
 * nudge-toast.ts
 * One shared on-page nudge: top-center, big, high contrast, short entrance slide.
 * Never a lockout: always dismissible, auto-hides after its duration.
 * Lives in its own shadow root on <html> at max z-index so site chrome cannot cover it.
 */

export const NUDGE_HOST_ID = 'tiltcheck-nudge-host';

/** Default on-screen time. Long enough to notice mid-round, short enough to not nag. */
export const NUDGE_DEFAULT_MS = 10_000;

export type NudgeLevel = 'soft' | 'strong';

export interface NudgeOptions {
  /** One short line. */
  text: string;
  level?: NudgeLevel;
  /** Auto-hide after this many ms. 0 keeps it until dismissed. */
  durationMs?: number;
  /** Optional action button (e.g. "Skip"). The close button is always there. */
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}

export interface NudgeHandle {
  dismiss: () => void;
  element: HTMLElement;
}

const STYLE = `
  :host { all: initial; }
  .wrap {
    position: fixed;
    top: 16px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 2147483647;
    pointer-events: none;
    display: flex;
    justify-content: center;
    width: min(92vw, 34rem);
  }
  .nudge {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    width: 100%;
    box-sizing: border-box;
    padding: 0.9rem 1rem 0.9rem 1.1rem;
    background: #0f1115;
    color: #ffffff;
    border: 2px solid #17c3b2;
    border-radius: 10px;
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.6);
    font: 700 1.05rem/1.35 ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace;
    animation: tc-nudge-in 260ms ease-out both;
  }
  .nudge.strong { border-color: #ff4a4a; }
  .nudge.leaving { animation: tc-nudge-out 220ms ease-in both; }
  .text { flex: 1; }
  button {
    font: inherit;
    font-size: 0.9rem;
    cursor: pointer;
    border: 0;
    border-radius: 6px;
    padding: 0.35rem 0.7rem;
  }
  .action { background: #17c3b2; color: #0f1115; }
  .close { background: transparent; color: rgba(255, 255, 255, 0.75); font-size: 1.1rem; padding: 0.2rem 0.45rem; }
  @keyframes tc-nudge-in {
    from { opacity: 0; transform: translateY(-14px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes tc-nudge-out {
    from { opacity: 1; }
    to { opacity: 0; transform: translateY(-10px); }
  }
  @media (prefers-reduced-motion: reduce) {
    .nudge, .nudge.leaving { animation: none; }
  }
`;

let current: NudgeHandle | null = null;

function ensureHost(doc: Document): ShadowRoot {
  let host = doc.getElementById(NUDGE_HOST_ID);
  if (!host) {
    host = doc.createElement('div');
    host.id = NUDGE_HOST_ID;
    (doc.documentElement || doc.body).appendChild(host);
  }
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  if (!shadow.querySelector('style')) {
    const style = doc.createElement('style');
    style.textContent = STYLE;
    shadow.appendChild(style);
  }
  return shadow;
}

/** Show a nudge. A new nudge replaces the one on screen. */
export function showNudge(opts: NudgeOptions, doc: Document = document): NudgeHandle {
  current?.dismiss();

  const shadow = ensureHost(doc);
  const wrap = doc.createElement('div');
  wrap.className = 'wrap';
  const box = doc.createElement('div');
  box.className = `nudge ${opts.level ?? 'soft'}`;
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');

  const text = doc.createElement('span');
  text.className = 'text';
  text.textContent = opts.text;
  box.appendChild(text);

  let done = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const dismiss = () => {
    if (done) return;
    done = true;
    if (timer !== null) clearTimeout(timer);
    box.classList.add('leaving');
    setTimeout(() => wrap.remove(), 220);
    if (current?.element === box) current = null;
    opts.onDismiss?.();
  };

  if (opts.actionLabel) {
    const action = doc.createElement('button');
    action.type = 'button';
    action.className = 'action';
    action.textContent = opts.actionLabel;
    action.addEventListener('click', () => {
      opts.onAction?.();
      dismiss();
    });
    box.appendChild(action);
  }

  const close = doc.createElement('button');
  close.type = 'button';
  close.className = 'close';
  close.setAttribute('aria-label', 'Dismiss');
  close.textContent = 'x';
  close.addEventListener('click', dismiss);
  box.appendChild(close);

  wrap.appendChild(box);
  shadow.appendChild(wrap);

  const duration = opts.durationMs ?? NUDGE_DEFAULT_MS;
  if (duration > 0) timer = setTimeout(dismiss, duration);

  current = { dismiss, element: box };
  return current;
}

/** Text of the nudge on screen, or null. Handy for tests and debugging. */
export function currentNudgeText(doc: Document = document): string | null {
  const host = doc.getElementById(NUDGE_HOST_ID);
  const boxes = Array.from(host?.shadowRoot?.querySelectorAll<HTMLElement>('.nudge') ?? []);
  const live = boxes.filter((box) => !box.classList.contains('leaving')).pop();
  return live?.querySelector('.text')?.textContent ?? null;
}

export function resetNudgesForTests(doc: Document = document): void {
  current = null;
  doc.getElementById(NUDGE_HOST_ID)?.remove();
}
