/* © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-11-30 */

import type { Metadata } from 'next';
import Link from 'next/link';
import React from 'react';

export const metadata: Metadata = {
  title: 'Degens Arena | TiltCheck',
  description: 'The live card table. A second player is required. Poker rooms do not launch.',
};

export default function DegensArenaPage() {
  return (
    <main className="min-h-screen bg-[#0a0c10] px-4 py-16 text-white">
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="text-4xl font-black uppercase tracking-tighter">Degens Arena</h1>
        <p className="text-lg text-gray-300">
          The live table is the lobby. Degens Against Decency deals there. A second player is required. Poker rooms do not launch.
        </p>
        <p className="text-sm text-gray-500">
          Trivia practice stays on Touch Grass. This page is the same door as the lobby.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/arena" className="btn btn-primary px-5 py-2.5 text-[11px] font-black uppercase">
            Open the lobby
          </Link>
          <Link href="/touch-grass" className="btn btn-secondary px-5 py-2.5 text-[11px] font-black uppercase">
            Touch Grass
          </Link>
        </div>
      </div>
    </main>
  );
}
