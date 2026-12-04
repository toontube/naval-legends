// Turns the two rules .docx files into HTML for /tin-cans-and-titans/rules/ and the downloadable PDF.
// Text stays as written in the docs. Only these edits are made:
//  - section titles become headings, spelling slips are fixed, dashes become colons
//  - "TBC" sections and the empty Rangeband table are marked "Coming soon"
//  - ability names link to their draft ability pages
// Usage: node scripts/build-rules.mjs "<Basic.docx>" "<Advanced.docx>"
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const [basicDocx, advancedDocx] = process.argv.slice(2);
if (!basicDocx || !advancedDocx) throw new Error('pass the Basic and Advanced .docx paths');

const TITLES = ['Board', 'Building a Deck', 'Resources', 'Gameplay', 'Torpedoes', 'Submarines', 'Aircraft', 'Winning', 'Special Abilities', 'Critical Hits', 'Rangeband table'];
const ABILITIES = { Smokescreen: 'smokescreen', Radar: 'radar', 'Advanced Radar': 'advanced-radar', Sonar: 'sonar', 'Advanced Sonar': 'advanced-sonar', 'Night-Fighting': 'night-fighting', 'Spotter Aircraft': 'spotter-aircraft' };
const TYPOS = [['damange', 'damage'], ['woth the followong', 'with the following'], ['reduceD', 'reduced'], ['shoot at it suffer', 'shooting at it suffer'], ['Compared the weight', 'Compare the weight'], ['and Allied deck', 'an Allied deck'], ['shoot down you aircraft', 'shoot down your aircraft'], ['in engaging at below it’s the range', 'is engaging below the range']];
// Card wording that changed after the docs were written (approved by Max): gun weight is printed as PEN, cost sits top left.
const CARD_NOTES = [
  ['weight of the guns from the value adjacent to them', 'weight of the guns (shown on cards as PEN) from the value adjacent to them'],
  ['letter in brackets after the guns calibre', 'letter in brackets after the guns calibre (the gun weight, shown on cards as PEN)'],
  ['<th>Gun Weight / Armour</th>', '<th>Gun Weight (PEN) / Armour (ARM)</th>'],
  ['top right of the card', 'top right of the card (top left on set 01 cards)'],
];
// Site edits made after the docs (approved by Max), kept here so a rebuild does not undo them.
const SITE_EDITS = [[' (as the Axis nations started the European and Pacific theatres of WW2)', '']];
// PROVISIONAL (Max approved, waiting on Drach, questions-for-drach.md Q9): the live game starts at 3 resources,
// +1 each turn, capped at 12 (src/lib/tct/rules.config.ts STARTING_RESOURCES). Keep these in step with that file.
const PROVISIONAL = '<p class="soon"><b>Provisional.</b> We changed the starting resources after playtests: at 1 resource nobody can afford a ship on the first two turns. Drachinifel has not confirmed this yet.</p>';
const RESOURCES_BASIC = [/<p>Resources represent[^<]*?You start the game with 1 resource each,[^<]*<\/p>/, '<p>Resources represent the food, oil, funding and other supplies needed to keep a fleet operational. You start the game with 3 resources each. At the end of each turn you discard unspent resources, and at the start of the next turn you gain 1 more than the turn before (3 on turn 1, 4 on turn 2, 5 on turn 3), to a maximum of 12.</p>' + PROVISIONAL];
// The Advanced draft gave the Axis a head start and the Allies +2 from turn 5. The live game uses one curve for both sides
// until Drach confirms, so that paragraph and its table give way to the same rule.
const RESOURCES_ADV = [/<p>Resources represent[^<]*?Allied deck, you start the game with 1 resource[^<]*<\/p>\s*(<p>Special cards[^<]*<\/p>)\s*<table[\s\S]*?<\/table>/, '<p>Resources represent the food, oil, funding and other supplies needed to keep a fleet operational. Both sides start the game with 3 resources. At the start of each turn any unused resources are discarded and you gain 1 more than the turn before (3 on turn 1, 4 on turn 2, 5 on turn 3), to a maximum of 12.</p>$1' + PROVISIONAL.replace('.</p>', '. The draft\'s Axis head start and the Allied +2 from turn 5 are on hold until he does.</p>')];
const soon = (what) => `<div class="soon"><b>Not in the rules yet.</b> ${what}</div>`;
const slug = (t) => t.toLowerCase().replace(/[^a-z]+/g, '-');

function convert(docx, prefix) {
  let html = execFileSync('pandoc', [docx, '-t', 'html', '--wrap=none'], { encoding: 'utf8' });
  for (const [a, b] of [...TYPOS, ...CARD_NOTES, ...SITE_EDITS]) html = html.split(a).join(b);
  html = html.replace(/ [–—] /g, ' - ').replace(/[–—]/g, '-');
  let section = '';
  html = html.replace(/<p>(?:<strong>)?([^<]+?)\s*(?:<\/strong>)?<\/p>/g, (m, text) => {
    const t = text.trim();
    if (TITLES.includes(t)) {
      section = t;
      if (t === 'Rangeband table') return `<h4>Rangeband table</h4>${soon('The rangeband damage table is empty in the current rules draft.')}`;
      return `<h3 id="${prefix}-${slug(t)}">${t}</h3>`;
    }
    if (t === 'TBC') return section === 'Submarines' ? soon('Submarine rules are not written yet.') : soon('Ability rules are not final. Each ability page shows the current draft.');
    if (section === 'Special Abilities' && ABILITIES[t]) return `<p><a href="/tin-cans-and-titans/${ABILITIES[t]}/">${t}</a></p>`;
    return m;
  });
  html = html.replace(...(prefix === 'basic' ? RESOURCES_BASIC : RESOURCES_ADV));
  return html.replace(/<table>/g, '<div class="scroll"><table>').replace(/<\/table>/g, '</table></div>');
}

fs.writeFileSync('src/data/cards/rules-basic.html', convert(basicDocx, 'basic'));
fs.writeFileSync('src/data/cards/rules-advanced.html', convert(advancedDocx, 'adv'));
console.log('wrote src/data/cards/rules-basic.html and rules-advanced.html');
