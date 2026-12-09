// The decks free battle offers: the 8-ship starter pair, and Drach's USN and IJN faction decks (60 ship cards each).
// Pure: the page (play.astro) and scripts/tct-sim.ts load the sheet JSON and pass it in.
import { STARTER, type Faction, type ShipDef } from './units.ts';
import { factionDefs, factionFleet, type FactionSheet } from './sheet.ts';

export type FleetId = 'starter-allied' | 'starter-axis' | 'usn' | 'ijn';
export type Fleet = { id: FleetId; label: string; fac: Faction; cards: string[]; vs: FleetId };

export function buildFleets(usn: FactionSheet, ijn: FactionSheet): { fleets: Fleet[]; defs: ShipDef[] } {
  return {
    defs: [...factionDefs(usn), ...factionDefs(ijn)],
    fleets: [
      { id: 'starter-allied', label: 'Starter Allied', fac: 'Allied', cards: STARTER.Allied, vs: 'starter-axis' },
      { id: 'starter-axis', label: 'Starter Axis', fac: 'Axis', cards: STARTER.Axis, vs: 'starter-allied' },
      { id: 'usn', label: 'US Navy', fac: 'Allied', cards: factionFleet(usn), vs: 'ijn' },
      { id: 'ijn', label: 'Imperial Japanese Navy', fac: 'Axis', cards: factionFleet(ijn), vs: 'usn' },
    ],
  };
}
