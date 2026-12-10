#!/bin/sh
# One step from a new Drach faction sheet to playable, rendered cards:
#   npm run tct:import -- <sheet.xlsx> <navy>        navy: rn | km | rm | usn | ijn
# 1. imports the sheet to src/data/cards/factions/<navy>.json (rejects the whole sheet on any bad row)
# 2. maps every row to a ShipDef (stops on an armour value or ability text the engine does not know yet)
# 3. renders the card fronts in the set-01 style and writes the .webp pair the game loads
# 4. runs the tests. Free battle then offers the new deck as soon as its rival deck exists (rn+km: UK vs Germany/Italy).
# Needs the CARD-GAME render venv and Google Chrome (same as CARD-GAME/set-01/tools).
set -e
[ $# -eq 2 ] || { echo "usage: npm run tct:import -- <sheet.xlsx> <navy>"; exit 2; }
PY=/Users/max/MOZUMA/CARD-GAME/set-01/.venv/bin/python
TMP=$(mktemp -d)
node scripts/tct-import-faction.ts "$1" "$2"
node scripts/tct-card-data.ts "$TMP/cards.json" "$2"
"$PY" scripts/tct-render-sheet-cards.py "$TMP/cards.json" "$TMP/png"
node scripts/tct-card-webp.mjs "$TMP/png"
rm -rf "$TMP"
npm test
echo "Done. Review: git status, then open /tin-cans-and-titans/play (npm run dev) and pick the new deck."
