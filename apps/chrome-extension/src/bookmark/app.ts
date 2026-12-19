// Copyright (c) 2026 Jamie Vargas. All rights reserved.
/**
 * TiltCheck bookmark: the in-page tools, no extension needed.
 *
 * Tools: ClickCheck (2s spin pause), Nope List, Sneaky Bet Alert, Keep the Win, Win Skim,
 * and the mash nudge ladder from #782 (nudge, louder nudge, Touch Grass).
 *
 * Ground rules:
 *  - One capture-phase click listener on window decides everything. Blocked clicks are
 *    swallowed there. No site button is ever set disabled, so nothing can be left stuck.
 *  - Everything lives in this tab. A page reload turns it all off, and the chip says so.
 *  - Non-custodial: reads the page, never moves money.
 */

import { classifyClick, createRapidClickLadder, SOFT_NUDGE_MS, STRONG_NUDGE_MS } from './ladder.js';
import { NUDGE_HOST_ID, showNudge } from './nudge.js';
import { haystackFromElement, haystackFromLocation, matchExclusion } from '../exclusion-taxonomy.js';
import { isCancelWithdrawalTarget } from '../reverse-withdrawal-shield.js';
import {
  ALL_CATEGORIES,
  CATEGORY_NAMES,
  cleanGameList,
  loadSettings,
  saveSettings,
  type BookmarkSettings,
} from './settings.js';
import { readBalance, readBetAmount, siteName, VAULT_QUERY } from './stake.js';

export const CLICKCHECK_PAUSE_MS = 2_000;
export const TOUCH_GRASS_MS = 120_000;
export const SNEAKY_CONFIRM_MS = 10_000;
export const WIN_SKIM_POLL_MS = 1_500;
/** A balance jump only counts as a win this soon after a bet click. Keeps deposits out. */
export const WIN_SKIM_BET_WINDOW_MS = 15_000;
export const NOPE_POLL_MS = 800;
export const UI_ATTR = 'data-tiltcheck-bookmark';

export const COPY = {
  chip: 'TiltCheck is on',
  chipHint: 'Reload the page to turn it off',
  already: 'TiltCheck is already on. Reload the page to turn it off.',
  paused: (s: number) => `Paused ${s}s`,
  keepTheWin: 'Keep the Win: cancel is off. That money already left the building.',
  nopeClick: (what: string) => `Nope List: ${what} is on your no list.`,
  nopePage: (what: string) => `You put ${what} on your Nope List.`,
  sneaky: (bet: string, line: string) => `Sneaky Bet Alert: this bet is ${bet}. Your line is ${line}.`,
  winSkim: (up: string, keep: string, pct: number) => `Up ${up} this session. Win Skim says vault ${keep} (${pct}%).`,
  touchGrass: 'Touch Grass',
  saved: 'Saved. Applies right now, in this tab.',
  unsupported: 'TiltCheck bookmark only runs on Stake.com and Stake.us.',
} as const;

const fmt = (n: number): string => (n >= 1 ? n.toFixed(2) : String(Number(n.toPrecision(4))));

const BASE_CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
  button { font: inherit; cursor: pointer; border-radius: 6px; border: 0; padding: .45rem .7rem; }
  .pri { background: #17c3b2; color: #0f1115; font-weight: 700; }
  .sec { background: transparent; color: #fff; border: 1px solid rgba(255,255,255,.35); }
`;

export interface BookmarkHandle {
  /** Second tap: say it is already on instead of loading again. */
  poke: () => void;
  stop: () => void;
  settings: () => BookmarkSettings;
  setSettings: (s: BookmarkSettings) => void;
  openSettings: () => void;
  touchGrassUntil: () => number;
  pausedUntil: () => number;
}

function el<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  cls?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = doc.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function mountHost(doc: Document, id: string, css: string): { host: HTMLElement; root: ShadowRoot } {
  doc.getElementById(id)?.remove();
  const host = doc.createElement('div');
  host.id = id;
  host.setAttribute(UI_ATTR, '');
  const root = host.attachShadow({ mode: 'open' });
  const style = doc.createElement('style');
  style.textContent = BASE_CSS + css;
  root.appendChild(style);
  (doc.body || doc.documentElement).appendChild(host);
  return { host, root };
}

function fromOurUi(event: Event): boolean {
  const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
  return path.some((n) => n instanceof Element && (n.hasAttribute(UI_ATTR) || n.id === NUDGE_HOST_ID));
}

function swallow(event: Event): void {
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
}

function nopeLabel(hit: { kind: 'slug' | 'category'; value: string }): string {
  return hit.kind === 'category' ? CATEGORY_NAMES[hit.value as keyof typeof CATEGORY_NAMES] ?? hit.value : hit.value;
}

export function installBookmark(win: Window = window): BookmarkHandle {
  const doc = win.document;
  let settings = loadSettings();
  let stopped = false;
  let pausedUntil = 0;
  let touchGrassUntil = 0;
  let sneakyOk: { amount: number; until: number } | null = null;
  let lastBetAt = 0;
  let baseline: number | null = null;
  let lastSkimProfit = 0;
  let nopeDismissedFor = '';
  let lastHref = '';
  const timers: ReturnType<typeof setInterval>[] = [];

  const ladder = createRapidClickLadder({ getPathname: () => win.location.pathname });

  // ---- "TiltCheck is on" chip -------------------------------------------------------------
  const chipUi = mountHost(
    doc,
    'tiltcheck-bookmark-chip',
    `
    .chip { position: fixed; left: 10px; bottom: 10px; z-index: 2147483646; display: flex; gap: .5rem;
      align-items: center; padding: .45rem .55rem .45rem .7rem; background: #0f1115; color: #fff;
      border: 2px solid #17c3b2; border-radius: 999px; font-size: 12px; box-shadow: 0 6px 24px rgba(0,0,0,.5); }
    .chip b { color: #17c3b2; }
    .hint { color: rgba(255,255,255,.7); }
    .chip button { padding: .2rem .55rem; font-size: 12px; }
    .chip.pulse { animation: p 900ms ease-out 2; }
    @keyframes p { 50% { transform: scale(1.08); border-color: #fff; } }
    @media (max-width: 480px) { .hint { display: none; } }
  `,
  );
  const chip = el(doc, 'div', 'chip');
  chip.setAttribute('role', 'status');
  chip.title = COPY.chipHint;
  const chipText = el(doc, 'span');
  chipText.append(el(doc, 'b', '', COPY.chip), el(doc, 'span', 'hint', ` . ${COPY.chipHint}`));
  const gear = el(doc, 'button', 'pri', 'Settings');
  gear.type = 'button';
  chip.append(chipText, gear);
  chipUi.root.appendChild(chip);

  // ---- "Paused 2s" chip over the bet button ---------------------------------------------------
  const pauseUi = mountHost(
    doc,
    'tiltcheck-bookmark-pause',
    `
    .p { position: fixed; display: none; z-index: 2147483646; pointer-events: none; padding: .35rem .6rem;
      background: #0f1115; color: #fff; border: 2px solid #17c3b2; border-radius: 6px; font-weight: 700;
      font-size: 14px; white-space: nowrap; }
  `,
  );
  const pauseChip = el(doc, 'div', 'p');
  pauseChip.setAttribute('role', 'status');
  pauseUi.root.appendChild(pauseChip);
  let pauseAnchor: Element | null = null;
  let pauseTick: ReturnType<typeof setInterval> | null = null;

  const hidePause = (): void => {
    pauseChip.style.display = 'none';
    if (pauseTick !== null) clearInterval(pauseTick);
    pauseTick = null;
  };
  const drawPause = (): void => {
    const left = pausedUntil - Date.now();
    if (left <= 0 || stopped) {
      hidePause();
      return;
    }
    pauseChip.textContent = COPY.paused(Math.ceil(left / 1000));
    pauseChip.style.display = 'block';
    const r = pauseAnchor && pauseAnchor.isConnected ? pauseAnchor.getBoundingClientRect() : null;
    if (r && (r.width || r.height)) {
      pauseChip.style.left = `${Math.max(4, r.left + r.width / 2 - 45)}px`;
      pauseChip.style.top = `${Math.max(4, r.top - 40)}px`;
    } else {
      pauseChip.style.left = '50%';
      pauseChip.style.top = '72px';
    }
  };
  const startPause = (anchor: Element): void => {
    pausedUntil = Date.now() + CLICKCHECK_PAUSE_MS;
    pauseAnchor = anchor;
    drawPause();
    if (pauseTick === null) pauseTick = setInterval(drawPause, 200);
  };

  // ---- Touch Grass ---------------------------------------------------------------------------
  let grassUi: { host: HTMLElement; root: ShadowRoot } | null = null;
  const endTouchGrass = (): void => {
    touchGrassUntil = 0;
    grassUi?.host.remove();
    grassUi = null;
  };
  const startTouchGrass = (reason: string): void => {
    touchGrassUntil = Date.now() + TOUCH_GRASS_MS;
    pausedUntil = 0;
    hidePause();
    grassUi = mountHost(
      doc,
      'tiltcheck-bookmark-grass',
      `
      .o { position: fixed; inset: 0; z-index: 2147483647; display: flex; align-items: center; justify-content: center;
        background: rgba(6,8,11,.94); color: #fff; text-align: center; padding: 1.5rem; }
      h2 { font-size: 2rem; margin: 0 0 .5rem; color: #17c3b2; }
      p { margin: .4rem 0; font-size: 1rem; }
      .t { font-size: 2.6rem; font-weight: 800; margin-top: 1rem; }
    `,
    );
    const o = el(doc, 'div', 'o');
    o.setAttribute('role', 'alertdialog');
    const box = el(doc, 'div');
    const t = el(doc, 'p', 't');
    box.append(el(doc, 'h2', '', COPY.touchGrass), el(doc, 'p', '', reason), el(doc, 'p', '', 'Bets are off for two minutes. Stand up. Drink water.'), t);
    o.appendChild(box);
    grassUi.root.appendChild(o);
    const tick = (): void => {
      const left = touchGrassUntil - Date.now();
      if (left <= 0 || stopped) {
        clearInterval(id);
        endTouchGrass();
        return;
      }
      const s = Math.ceil(left / 1000);
      t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    };
    const id = setInterval(tick, 250);
    timers.push(id);
    tick();
  };

  // ---- Nope List page cover ------------------------------------------------------------------
  let nopeUi: { host: HTMLElement; root: ShadowRoot } | null = null;
  const hideNopeCover = (): void => {
    nopeUi?.host.remove();
    nopeUi = null;
  };
  const showNopeCover = (what: string, key: string): void => {
    if (nopeUi) return;
    nopeUi = mountHost(
      doc,
      'tiltcheck-bookmark-nope',
      `
      .o { position: fixed; inset: 0; z-index: 2147483645; display: flex; align-items: center; justify-content: center;
        background: rgba(6,8,11,.96); color: #fff; text-align: center; padding: 1.5rem; }
      h2 { font-size: 1.7rem; margin: 0 0 .5rem; color: #ff4a4a; }
      .row { display: flex; gap: .6rem; justify-content: center; margin-top: 1.2rem; flex-wrap: wrap; }
    `,
    );
    const o = el(doc, 'div', 'o');
    o.setAttribute('role', 'alertdialog');
    const box = el(doc, 'div');
    const row = el(doc, 'div', 'row');
    const back = el(doc, 'button', 'pri', 'Back to the lobby');
    back.type = 'button';
    back.addEventListener('click', () => {
      hideNopeCover();
      win.location.assign('/casino/home');
    });
    const anyway = el(doc, 'button', 'sec', 'Play it anyway');
    anyway.type = 'button';
    anyway.addEventListener('click', () => {
      nopeDismissedFor = key;
      hideNopeCover();
    });
    row.append(back, anyway);
    box.append(el(doc, 'h2', '', 'Nope.'), el(doc, 'p', '', COPY.nopePage(what)), row);
    o.appendChild(box);
    nopeUi.root.appendChild(o);
  };
  const checkNopePage = (): void => {
    if (stopped) return;
    const key = win.location.pathname + win.location.search;
    if (key !== lastHref) {
      lastHref = key;
      if (nopeDismissedFor && nopeDismissedFor !== key) nopeDismissedFor = '';
    }
    if (!settings.nopeList) {
      hideNopeCover();
      return;
    }
    const hit = matchExclusion(haystackFromLocation(win.location), settings.nopeGames, settings.nopeCategories);
    if (!hit || nopeDismissedFor === key) {
      hideNopeCover();
      return;
    }
    showNopeCover(nopeLabel(hit), key);
  };

  // ---- Win Skim ------------------------------------------------------------------------------
  const checkWinSkim = (): void => {
    if (stopped) return;
    const bal = readBalance(doc);
    if (bal === null) return;
    if (baseline === null) {
      baseline = bal;
      return;
    }
    if (!settings.winSkim) return;
    const profit = bal - baseline;
    const recentBet = Date.now() - lastBetAt <= WIN_SKIM_BET_WINDOW_MS;
    if (!recentBet || profit < settings.winSkimMinProfit || profit <= lastSkimProfit * 1.5) return;
    lastSkimProfit = profit;
    const keep = (profit * settings.winSkimPercent) / 100;
    showNudge(
      {
        text: COPY.winSkim(fmt(profit), fmt(keep), settings.winSkimPercent),
        level: 'soft',
        durationMs: 15_000,
        actionLabel: 'Open Vault',
        onAction: () => {
          // GUESS: Stake opens the Vault tab from this query. Not confirmed on live Stake.
          win.history.pushState(null, '', win.location.pathname + VAULT_QUERY);
          win.dispatchEvent(new PopStateEvent('popstate'));
        },
      },
      doc,
    );
  };

  // ---- The one click listener ------------------------------------------------------------------
  const onClick = (event: MouseEvent): void => {
    if (stopped || fromOurUi(event)) return;
    const target = event.target;
    if (!(target instanceof Element)) return;

    if (Date.now() < touchGrassUntil) {
      swallow(event);
      return;
    }

    if (settings.keepTheWin && isCancelWithdrawalTarget(target)) {
      swallow(event);
      showNudge({ text: COPY.keepTheWin, level: 'strong', durationMs: STRONG_NUDGE_MS }, doc);
      return;
    }

    if (settings.nopeList && (settings.nopeGames.length || settings.nopeCategories.length)) {
      const hay = haystackFromElement(target);
      const hit = hay ? matchExclusion(hay, settings.nopeGames, settings.nopeCategories) : null;
      if (hit) {
        swallow(event);
        showNudge({ text: COPY.nopeClick(nopeLabel(hit)), level: 'strong', durationMs: STRONG_NUDGE_MS }, doc);
        return;
      }
    }

    const kind = classifyClick(target, win.location.pathname);
    if (kind === 'ignore') return;

    if (settings.nudges) {
      const outcome = ladder.record(target);
      if (outcome.action === 'lock') {
        swallow(event);
        startTouchGrass(outcome.reason);
        return;
      }
      if (outcome.action === 'nudge') {
        showNudge(
          { text: outcome.text, level: outcome.level, durationMs: outcome.level === 'soft' ? SOFT_NUDGE_MS : STRONG_NUDGE_MS },
          doc,
        );
      }
    }

    if (settings.clickCheck && Date.now() < pausedUntil) {
      swallow(event);
      drawPause();
      return;
    }

    if (settings.sneakyBet) {
      const amount = readBetAmount(doc);
      const ok = sneakyOk && sneakyOk.amount === amount && Date.now() < sneakyOk.until;
      if (amount !== null && amount > settings.sneakyBetThreshold && !ok) {
        swallow(event);
        showNudge(
          {
            text: COPY.sneaky(fmt(amount), fmt(settings.sneakyBetThreshold)),
            level: 'strong',
            durationMs: SNEAKY_CONFIRM_MS,
            actionLabel: 'Bet it anyway',
            onAction: () => {
              sneakyOk = { amount, until: Date.now() + SNEAKY_CONFIRM_MS };
            },
          },
          doc,
        );
        return;
      }
    }

    // The click goes through. Start the pause after it lands.
    lastBetAt = Date.now();
    if (settings.clickCheck) {
      const anchor = target.closest('button, [role="button"]') ?? target;
      setTimeout(() => {
        if (!stopped) startPause(anchor);
      }, 0);
    }
  };
  win.addEventListener('click', onClick, true);

  // ---- Settings panel ----------------------------------------------------------------------
  let panelUi: { host: HTMLElement; root: ShadowRoot } | null = null;
  const closeSettings = (): void => {
    panelUi?.host.remove();
    panelUi = null;
  };
  const openSettings = (): void => {
    if (panelUi) return;
    panelUi = mountHost(
      doc,
      'tiltcheck-bookmark-settings',
      `
      .o { position: fixed; inset: 0; z-index: 2147483647; display: flex; align-items: flex-end; justify-content: center;
        background: rgba(0,0,0,.55); }
      .p { width: min(100vw, 30rem); max-height: 88vh; overflow: auto; background: #0f1115; color: #fff;
        border: 2px solid #17c3b2; border-radius: 12px 12px 0 0; padding: 1rem; font-size: 14px; }
      @media (min-width: 700px) { .o { align-items: center; } .p { border-radius: 12px; } }
      h2 { margin: 0 0 .2rem; font-size: 1.1rem; color: #17c3b2; }
      .sub { margin: 0 0 .8rem; color: rgba(255,255,255,.7); font-size: 12px; }
      label { display: flex; align-items: center; justify-content: space-between; gap: .6rem; padding: .45rem 0;
        border-bottom: 1px solid rgba(255,255,255,.08); }
      label.cat { justify-content: flex-start; border: 0; padding: .2rem 0; }
      input[type=checkbox] { width: 20px; height: 20px; accent-color: #17c3b2; }
      input[type=number], textarea { background: #000; color: #fff; border: 1px solid #2a3344; border-radius: 6px;
        padding: .4rem; font: inherit; }
      input[type=number] { width: 6.5rem; text-align: right; }
      textarea { width: 100%; min-height: 3.5rem; }
      fieldset { border: 1px solid rgba(255,255,255,.12); border-radius: 8px; margin: .6rem 0; padding: .5rem .7rem; }
      legend { color: #17c3b2; padding: 0 .3rem; }
      .row { display: flex; gap: .6rem; justify-content: flex-end; margin-top: .9rem; }
    `,
    );
    const s = settings;
    const o = el(doc, 'div', 'o');
    const p = el(doc, 'div', 'p');
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'TiltCheck settings');
    p.append(
      el(doc, 'h2', '', 'TiltCheck settings'),
      el(doc, 'p', 'sub', `Saved on this ${siteName(win.location.hostname)} browser only. Not your dashboard.`),
    );

    const box = (name: string, key: keyof BookmarkSettings, hint: string): HTMLInputElement => {
      const l = el(doc, 'label');
      const span = el(doc, 'span', '', name);
      span.title = hint;
      const i = el(doc, 'input');
      i.type = 'checkbox';
      i.name = key;
      i.checked = Boolean(s[key]);
      l.append(span, i);
      p.appendChild(l);
      return i;
    };
    const number = (name: string, key: keyof BookmarkSettings, step: string): HTMLInputElement => {
      const l = el(doc, 'label');
      const i = el(doc, 'input');
      i.type = 'number';
      i.name = key;
      i.step = step;
      i.min = '0';
      i.value = String(s[key]);
      l.append(el(doc, 'span', '', name), i);
      p.appendChild(l);
      return i;
    };

    const fClick = box('ClickCheck (2-second spin pause)', 'clickCheck', 'Pauses the bet button for 2s after each bet.');
    const fNudge = box('Mash nudges', 'nudges', 'Nudge, louder nudge, then a Touch Grass.');
    const fSneaky = box('Sneaky Bet Alert', 'sneakyBet', 'Stops a bet over your line until you confirm.');
    const fSneakyAmt = number('Sneaky line (bet over this)', 'sneakyBetThreshold', '0.01');
    const fKeep = box('Keep the Win (no cancel-withdrawal)', 'keepTheWin', 'Blocks cancel on a pending withdrawal.');
    const fSkim = box('Win Skim', 'winSkim', 'Prompts you to vault part of a win.');
    const fSkimPct = number('Win Skim: keep %', 'winSkimPercent', '1');
    const fSkimMin = number('Win Skim: once up at least', 'winSkimMinProfit', '1');
    const fNope = box('Nope List', 'nopeList', 'Blocks the games you pick.');

    const fs = el(doc, 'fieldset');
    fs.appendChild(el(doc, 'legend', '', 'Nope List games'));
    const cats = ALL_CATEGORIES.map((c) => {
      const l = el(doc, 'label', 'cat');
      const i = el(doc, 'input');
      i.type = 'checkbox';
      i.value = c;
      i.checked = s.nopeCategories.includes(c);
      l.append(i, el(doc, 'span', '', CATEGORY_NAMES[c]));
      fs.appendChild(l);
      return i;
    });
    const titles = el(doc, 'textarea');
    titles.placeholder = 'Titles, comma separated: plinko, gates of olympus';
    titles.value = s.nopeGames.join(', ');
    fs.append(el(doc, 'p', 'sub', 'Titles'), titles);
    p.appendChild(fs);

    const row = el(doc, 'div', 'row');
    const cancel = el(doc, 'button', 'sec', 'Close');
    cancel.type = 'button';
    cancel.addEventListener('click', closeSettings);
    const save = el(doc, 'button', 'pri', 'Save');
    save.type = 'button';
    save.addEventListener('click', () => {
      setSettings({
        clickCheck: fClick.checked,
        nudges: fNudge.checked,
        sneakyBet: fSneaky.checked,
        sneakyBetThreshold: Number(fSneakyAmt.value),
        keepTheWin: fKeep.checked,
        winSkim: fSkim.checked,
        winSkimPercent: Number(fSkimPct.value),
        winSkimMinProfit: Number(fSkimMin.value),
        nopeList: fNope.checked,
        nopeGames: cleanGameList(titles.value),
        nopeCategories: cats.filter((c) => c.checked).map((c) => c.value as BookmarkSettings['nopeCategories'][number]),
      });
      closeSettings();
      showNudge({ text: COPY.saved, level: 'soft', durationMs: 4_000 }, doc);
    });
    row.append(cancel, save);
    p.appendChild(row);
    o.appendChild(p);
    o.addEventListener('click', (e) => {
      if (e.target === o) closeSettings();
    });
    panelUi.root.appendChild(o);
  };
  gear.addEventListener('click', openSettings);

  const setSettings = (next: BookmarkSettings): void => {
    saveSettings(next);
    settings = loadSettings();
    // If storage is blocked, still apply for this tab.
    if (JSON.stringify(settings) !== JSON.stringify(next)) settings = { ...next };
    if (!settings.clickCheck) {
      pausedUntil = 0;
      hidePause();
    }
    nopeDismissedFor = '';
    checkNopePage();
  };

  timers.push(setInterval(checkNopePage, NOPE_POLL_MS), setInterval(checkWinSkim, WIN_SKIM_POLL_MS));
  checkNopePage();
  checkWinSkim();

  const stop = (): void => {
    stopped = true;
    win.removeEventListener('click', onClick, true);
    timers.forEach(clearInterval);
    hidePause();
    endTouchGrass();
    hideNopeCover();
    closeSettings();
    chipUi.host.remove();
    pauseUi.host.remove();
  };

  return {
    poke: () => {
      chip.classList.remove('pulse');
      void chip.offsetWidth;
      chip.classList.add('pulse');
      showNudge({ text: COPY.already, level: 'soft', durationMs: 5_000 }, doc);
    },
    stop,
    settings: () => settings,
    setSettings,
    openSettings,
    touchGrassUntil: () => touchGrassUntil,
    pausedUntil: () => pausedUntil,
  };
}
