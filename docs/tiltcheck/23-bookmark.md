<!-- Copyright (c) 2026 Jamie Vargas. All rights reserved. -->

# TiltCheck Bookmark

The in-page tools on Stake.com and Stake.us with no extension. One bookmark, tap it on the casino tab, the tools load in that tab. Install page: [tiltcheck.me/bookmark](../bookmark/).

## What it loads

- **ClickCheck**: 2-second pause after each counted bet. Shows a "Paused 2s" chip. Blocks the click instead of disabling the button, so nothing is left greyed out.
- **Mash nudges**: the #782 ladder. Only real bets and round starts count. Bet size, +/-, 1/2, 2x, Max, tabs, autobet and Cashout never count. Nudge, louder nudge, then Touch Grass for 2 minutes.
- **Nope List**: blocks tiles and covers game pages for chosen game types and titles.
- **Sneaky Bet Alert**: a bet over the set amount waits for a "Bet it anyway".
- **Keep the Win**: cancel on a pending withdrawal is blocked.
- **Win Skim**: after a win that follows a bet, suggests vaulting a set % of it. The player moves the money.

## How it behaves

- Tapping it twice does not load twice. The second tap says it is already on.
- A "TiltCheck is on" chip sits bottom left and says a reload turns it off.
- On any other site it shows one line saying it only runs on Stake and Stake.us, and does nothing else.

## Settings

Saved in the casino site's localStorage (`tiltcheck_bookmark_settings`), edited from the Settings button on the chip. Not the dashboard: the dashboard session lives on tiltcheck.me and the worker only answers CORS for the Pages origin, so a script running as stake.com cannot read it. Field names follow the dashboard settings so a later sync maps 1:1.

## Build

- Source: `apps/chrome-extension/src/bookmark/`
- Build: `pnpm --filter @tiltcheck/chrome-extension build:bookmark` writes `scripts/pages-assets/bookmark/tiltcheck-bookmark.min.js`, which the Pages build turns into the install page.
- Tests: `apps/chrome-extension/tests/unit/bookmark*.test.ts`, `tests/pages-bookmark.test.ts`.

## Known gaps

- Stake selectors (bet amount, balance, vault link) are guesses until checked on live Stake.
- Slots run in the game provider's frame. ClickCheck and the nudges only see Stake Originals.
- Keyboard bet hotkeys are not paused.
