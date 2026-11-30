/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-11-30 */

import type { Metadata } from 'next';
import Link from 'next/link';
import BrandTagline from '@/components/BrandTagline';
import { DISCORD_INVITE_URL } from '@/lib/site-links';

export const metadata: Metadata = {
  title: 'Degens Against Decency | Touch Grass',
  description:
    'How a Degens Against Decency round works. Practice the prompts, then roast with the table on Discord. No buy-in, no chips held, no rake.',
};

const ROUND_STEPS = [
  {
    title: 'Black card drops',
    body: '3 to 7 players. One degen is Card Czar and reads the black prompt. That is the whole assignment.',
  },
  {
    title: 'White cards fill it',
    body: 'Everyone else plays a white answer card. Fill the blank. If it is not funny, it is just paper.',
  },
  {
    title: 'Czar awards the point',
    body: 'The Card Czar picks the funniest fill. Point to that player. Next round, the crown moves.',
  },
] as const;

export default function TouchGrassCardsPage() {
  return (
    <div className="public-page public-page--tight text-white">
      <section className="public-page-section px-4">
        <div className="landing-shell space-y-4">
          <h1 className="text-3xl font-black uppercase tracking-tighter md:text-4xl">
            Degens Against Decency
          </h1>
          <p className="max-w-2xl text-sm text-gray-400">
            The live degen card game. Black prompt, white answers, one Card Czar. Same shape as the
            filthy party card game, written for casino degenerates. This page is the explainer and
            the door. It does not deal a second game.
          </p>
        </div>
      </section>

      <section className="public-page-section px-4" aria-labelledby="cards-table">
        <div className="landing-shell space-y-4">
          <h2 id="cards-table" className="text-xl font-black uppercase tracking-tight">
            What the table is
          </h2>
          <p className="max-w-2xl text-sm text-gray-400">
            A round is a black prompt card, a pile of white answer cards, and a point for the
            funniest fill. No buy-in. TiltCheck does not hold chips. No rake. A point is bragging
            rights, not a balance. If another table asks you to load money, that table is sus.
          </p>
        </div>
      </section>

      <section className="public-page-section px-4" aria-labelledby="cards-round">
        <div className="landing-shell space-y-4">
          <h2 id="cards-round" className="text-xl font-black uppercase tracking-tight">
            How a round works
          </h2>
          <ol className="grid list-decimal gap-4 pl-5">
            {ROUND_STEPS.map((step) => (
              <li key={step.title} className="public-page-card space-y-2">
                <h3 className="public-page-card__title">{step.title}</h3>
                <p className="text-sm text-gray-400">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="public-page-section px-4" aria-labelledby="cards-who">
        <div className="landing-shell space-y-4">
          <h2 id="cards-who" className="text-xl font-black uppercase tracking-tight">
            Who it is for
          </h2>
          <p className="max-w-2xl text-sm text-gray-400">
            Off-ramp for when the casino tab is cooked. You are not due. Parking a heater here
            beats donating it back to the spin, which is how a good run gets rinsed. Sit down,
            roast your friends, and leave the reels alone.
          </p>
        </div>
      </section>

      <section className="public-page-section px-4" aria-labelledby="cards-actions">
        <div className="landing-shell space-y-4">
          <h2 id="cards-actions" className="text-xl font-black uppercase tracking-tight">
            Sit down
          </h2>
          <p className="max-w-2xl text-sm text-gray-400">
            Practice prompts are already live. Discord is where the table talks back. If you were
            waiting on a buy-in, that is soon™. We do not take one.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/arena"
              className="btn btn-primary inline-flex text-sm font-black uppercase"
            >
              Open the lobby
            </Link>
            <Link
              href="/touch-grass/dad"
              className="btn btn-primary inline-flex text-sm font-black uppercase"
            >
              Practice table
            </Link>
            <a
              href={DISCORD_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary inline-flex text-sm font-black uppercase"
            >
              Open in Discord
            </a>
            <Link
              href="/touch-grass"
              className="btn btn-primary inline-flex text-sm font-black uppercase"
            >
              Back to Touch Grass
            </Link>
          </div>
        </div>
      </section>

      <footer className="public-page-section px-4">
        <div className="landing-shell">
          <BrandTagline />
        </div>
      </footer>
    </div>
  );
}
