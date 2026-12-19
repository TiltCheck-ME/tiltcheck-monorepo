// Copyright (c) 2026 Jamie Vargas. All rights reserved.
/**
 * Stake / Stake.us page reads for the bookmark.
 *
 * SELECTOR STATUS: every selector in this file is a GUESS unless its comment says otherwise.
 * None were checked against live stake.com or stake.us markup for this build. Each read
 * falls back to null, so a wrong guess means a tool stays quiet, never that a button breaks.
 */

/** Hosts the bookmark runs on. Exact host or a subdomain (www.stake.com). */
export const SUPPORTED_HOSTS: readonly string[] = ['stake.com', 'stake.us'];

export function isSupportedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, '');
  return SUPPORTED_HOSTS.some((s) => h === s || h.endsWith(`.${s}`));
}

export function siteName(hostname: string): string {
  return /(^|\.)stake\.us$/i.test(hostname) ? 'Stake.us' : 'Stake';
}

/**
 * Bet amount field on Stake Originals.
 * GUESS: Stake's amount input has used data-testid="input-game-amount" in public userscripts;
 * not confirmed here. The rest are broad fallbacks.
 */
export const BET_AMOUNT_SELECTORS: readonly string[] = [
  'input[data-testid="input-game-amount"]', // GUESS
  'input[data-test="input-game-amount"]', // GUESS
  '[data-testid="bet-amount"] input', // GUESS
  'input[data-testid*="amount" i]', // GUESS, broad
  'input[name*="amount" i]', // GUESS, broad
];

/**
 * Balance in the top bar.
 * From the AutoVault userscript (apps/web/public/userscripts, Stake.us) which reads these on
 * Stake.us. Still marked GUESS for stake.com and for this build.
 */
export const BALANCE_SELECTORS: readonly string[] = [
  '[data-testid="coin-toggle"] .content span[data-ds-text="true"]', // from AutoVault (Stake.us)
  '[data-testid="balance-toggle"] .content span[data-ds-text="true"]', // from AutoVault (Stake.us)
  '[data-testid="user-balance"] .numeric', // from AutoVault
  '.numeric.variant-highlighted', // from AutoVault, broad
];

/** GUESS: Stake opens the wallet modal on the Vault tab from this query. Not confirmed. */
export const VAULT_QUERY = '?tab=vault&modal=wallet';

/**
 * Parse "1,234.56", "1.234,56", "$12.00", "0.00012345 BTC". Returns null for anything that
 * is not exactly one number.
 */
export function parseAmount(text: string | null | undefined): number | null {
  if (text == null) return null;
  const m = String(text).replace(/\u00a0/g, ' ').match(/[-+]?\d[\d\s,.'\u2019]*/g);
  if (!m || m.length !== 1) return null;
  let s = m[0].replace(/[\s'\u2019]/g, '');
  const dot = s.lastIndexOf('.');
  const comma = s.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) {
    s = dot > comma ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  } else if (comma >= 0) {
    const parts = s.split(',');
    s = parts.length === 2 && parts[1].length <= 2 ? `${parts[0]}.${parts[1]}` : s.replace(/,/g, '');
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

function firstAmount(doc: Document, selectors: readonly string[], min: number): number | null {
  for (const sel of selectors) {
    let el: Element | null = null;
    try {
      el = doc.querySelector(sel);
    } catch {
      continue;
    }
    if (!el) continue;
    const raw = el instanceof HTMLInputElement ? el.value : el.textContent;
    const n = parseAmount(raw);
    if (n !== null && n >= min) return n;
  }
  return null;
}

export function readBetAmount(doc: Document): number | null {
  const n = firstAmount(doc, BET_AMOUNT_SELECTORS, 0);
  return n !== null && n > 0 ? n : null;
}

export function readBalance(doc: Document): number | null {
  return firstAmount(doc, BALANCE_SELECTORS, 0);
}
