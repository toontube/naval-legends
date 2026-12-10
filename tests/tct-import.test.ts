import { test } from 'node:test';
import { existsSync as require_exists } from 'node:fs';
import assert from 'node:assert/strict';
import { readSheet, readDocxTables } from '../scripts/lib/ooxml.ts';
import { parseFactionSheet, checkDeck, NAVY_DECK, DECKS, FACTION_DECK, type Cell } from '../src/lib/tct/factions.ts';
import { parseCalibreTable } from '../src/lib/tct/tables.ts';

const c = (v: string, italic = false): Cell => ({ v, italic });
const sheet = (...rows: string[][]) => rows.map((r) => r.map((v) => c(v)));

test('xlsx reader: cell text, inline strings, and italics from the style or from rich text', () => {
  const rows = readSheet('tests/fixtures/navcard-mini.xlsx');
  assert.equal(rows[0][0].v, 'USN');
  assert.deepEqual(rows[2].map((x) => x.v), ['USS Fletcher', '3', '4', '7', 'vl', '5 x 5" (L)']);
  assert.deepEqual([rows[2][0].italic, rows[3][0].italic, rows[4][0].italic], [false, true, true]);
});

test('faction sheet: drop in, find the header, flag italic names as special cards, keep other columns', () => {
  const ships = parseFactionSheet(readSheet('tests/fixtures/navcard-mini.xlsx'), 'usn');
  assert.deepEqual(ships.map((s) => [s.name, s.special, s.cost, s.hp, s.spd, s.arm, s.copies]), [
    ['USS Fletcher', false, 3, 4, 7, 'VL', 1], ["USS O'Bannon", true, 3, 4, 7, 'VL', 1], ['USS Fletcher', true, 2, 3, 7, 'VL', 1]]);
  assert.deepEqual(ships[0].extra, { Main: '5 x 5" (L)' });
  assert.equal(ships[0].deck, 'us');
});

test('faction sheet: rejects the whole sheet and says what to fix', () => {
  assert.throws(() => parseFactionSheet(sheet(['Ship', 'Cost', 'HP']), 'usn'), /no column for: spd, arm\. Headers found: Ship \| Cost \| HP/);
  assert.throws(() => parseFactionSheet(sheet(['Ship', 'Cost', 'HP', 'SPD', 'ARM'], ['X', 'two', '4', '7', 'VL'], ['Y', '2', '4', '7', 'Q']), 'usn'),
    /row 2: cost "two" is not a number\nrow 3: armour "Q"/);
  assert.throws(() => parseFactionSheet(sheet(['Ship', 'Cost', 'HP', 'SPD', 'ARM']), 'kriegsmarine'), /unknown navy/);
});

test('factions: Italy plays in the German deck, sides per Drach, 60 ships per base deck', () => {
  assert.equal(NAVY_DECK.rm, NAVY_DECK.km);
  assert.deepEqual([DECKS.us.side, DECKS.uk.side, DECKS.de.side, DECKS.jp.side], ['Allied', 'Allied', 'Axis', 'Axis']);
  const ship = { navy: 'usn', deck: 'us' as const, name: 'X', special: false, cost: 1, hp: 1, spd: 1, arm: 'VL', extra: {} };
  assert.deepEqual(checkDeck([{ ...ship, copies: FACTION_DECK.SHIPS }]), []);
  assert.match(checkDeck([{ ...ship, copies: 59 }])[0], /59 ship cards/);
});

test('rules docx: the calibre-to-damage table becomes CALIBRE_DAMAGE rows, other tables ignored', () => {
  assert.deepEqual(parseCalibreTable(readDocxTables('tests/fixtures/rules-mini.docx')), [[5.9, 1], [8, 2], [14, 3], [99, 5]]);
  assert.throws(() => parseCalibreTable([[['Target Speed', 'Roll']]]), /found 0/);
  assert.throws(() => parseCalibreTable([[['Calibre', 'Damage'], ['8"', '2'], ['6"', '1']]]), /not ascending/);
});

test('faction sheet: NavCardUSN layout (blank name header, section row, NONE armour, two-column batteries)', () => {
  const rows = sheet(
    ['', 'Cost', 'Speed', 'Health', 'Armour', 'Firepower', 'AC', 'Main Battery', '', 'Torpedo Battery', 'Number in Deck', 'Special Abilities'],
    ['US', '', '', '', '', '', '', '', '', '', '60'],
    ['Iowa', '9', '5', '13', 'VH', 'VH', 'U', 'U', '9 * 16" (UH)', '', '2'],
    ['Fletcher', '4', '6', '2', 'NONE', 'VL', 'S', 'S', '5 * 5" (VL)', '10C', '4'],
  );
  rows[3][0].italic = true;
  const ships = parseFactionSheet(rows, 'usn');
  assert.deepEqual(ships.map((s) => [s.name, s.special, s.cost, s.hp, s.spd, s.arm, s.copies]),
    [['Iowa', false, 9, 13, 5, 'VH', 2], ['Fletcher', true, 4, 2, 6, 'NONE', 4]]);
  assert.deepEqual(ships[0].extra, { Firepower: 'VH', AC: 'U', 'Main Battery': 'U', 'Main Battery #2': '9 * 16" (UH)' });
  assert.equal(ships[1].extra['Torpedo Battery'], '10C');
});

test('faction sheet: NavCardIJN layout (numeric armour, "US" total row then an untotalled "IJN" row, 0-copy ship)', () => {
  const rows = sheet(
    ['', 'Cost', 'Speed', 'Health', 'Armour', 'Firepower', 'AA', 'TDS', 'AC', 'Main Battery', '', 'Secondary Battery', '', 'Torpedo Battery', 'Number in Deck', 'Special Abilities'],
    ['US', '', '', '', '', '', '', '', '', '', '', '', '', '', '60'],
    ['IJN'],
    ['Yamato', '9.5', '4', '16', '6', '12', '2', 'H', 'U', 'U', '9 * 18.1" (UH)', 'M', '6 * 6.1" (L)', '', '1'],
    ['Katori', '2.25', '2', '4', '2', '1', '1', 'L', 'S', 'S', '4 * 5.5" (VL)', 'S', '2 * 5" (VL)', '2P, 2S', '0'],
  );
  const ships = parseFactionSheet(rows, 'ijn');
  assert.deepEqual(ships.map((s) => [s.name, s.cost, s.hp, s.spd, s.arm, s.copies, s.deck]),
    [['Yamato', 9.5, 16, 4, '6', 1, 'jp'], ['Katori', 2.25, 4, 2, '2', 0, 'jp']]);
  assert.equal(ships[0].extra.Firepower, '12');
  assert.throws(() => parseFactionSheet(sheet(rows[0].map((x) => x.v), ['X', '1', '1', '1', '-1']), 'ijn'), /armour "-1"/);
});

test('real sheets: USN 30 ships / 4 specials / 60 copies, IJN imports', () => {
  const usn = parseFactionSheet(readSheet('/Users/max/MOZUMA/CARD-GAME/rules/navcard-usn.xlsx'), 'usn');
  assert.deepEqual([usn.length, usn.filter((s) => s.special).length, usn.reduce((n, s) => n + s.copies, 0)], [30, 4, 60]);
  const ijn = parseFactionSheet(readSheet('/Users/max/MOZUMA/CARD-GAME/rules/navcard-ijn.xlsx'), 'ijn');
  assert.ok(ijn.every((s) => s.deck === 'jp'));
}, { skip: !require_exists('/Users/max/MOZUMA/CARD-GAME/rules/navcard-usn.xlsx') });
