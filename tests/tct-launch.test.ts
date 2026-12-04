// Launch audit 2026-12-04 (P0-1, P1-1, P1-3): the card section must lead people to the browser game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const PLAY = '/tin-cans-and-titans/play/';

test('tab bar has a Play tab first in the Learn group', () => {
  const layout = read('layouts/CardsLayout.astro');
  assert.match(layout, /label: 'Learn', links: \[\['\/tin-cans-and-titans\/play\/', 'Play', 'play'\]/);
  assert.match(read('pages/tin-cans-and-titans/play.astro'), /tab="play"/);
});

test('landing hero: primary Play button before Print and play, title is not "Card database"', () => {
  const idx = read('pages/tin-cans-and-titans/index.astro');
  const hero = idx.slice(idx.indexOf('<header class="hero">'), idx.indexOf('</header>'));
  assert.ok(hero.includes(`<a class="btn" href="${PLAY}">Play in your browser</a>`));
  assert.ok(hero.indexOf(PLAY) < hero.indexOf('print-and-play'));
  assert.match(hero, /in your browser/);
  assert.doesNotMatch(idx, /title="Card database"/);
});

test('quickstart and how-to-play link to the browser game', () => {
  for (const p of ['quickstart', 'how-to-play']) assert.ok(read(`pages/tin-cans-and-titans/${p}.astro`).includes(`href="${PLAY}"`), p);
});

test('fate flip buttons are at least 44px', () => {
  const css = read('layouts/CardsLayout.astro').match(/\.tile-flip\{[^}]*\}/)![0];
  assert.match(css, /width:44px;height:44px/);
});
