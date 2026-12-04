// DRACH_PERSONA flag. Drachinifel approved his name for the bot (2026-12-04), so DRACH_PERSONA=Drach turns him on in
// every env, production included. Any other value (or unset) is "the Admiral": the flag is the kill switch.
// A Drach line is used only once drachApprovedBy is set; until then the neutral line shows, with no label.
// Every opponent name on the play page comes from WHO below; tests fail on a hard-coded name elsewhere.
export type Persona = 'Admiral' | 'Drach';
export type LineRow = { id: string; admiral: string; drach?: string; drachApprovedBy?: string | null };
export type Line = { text: string; speaker: string; pending: boolean };
// name: mid-sentence ("You beat the Admiral."); Name: sentence start ("The Admiral wins."); vs: after "Free battle".
// logo: the opponent portrait image. Only Drach has one (his real logo, already on the site's trust strip); it renders
// only when the persona resolves to Drach. Admiral: the anchor badge.
export type Who = { persona: Persona; title: string; speaker: string; name: string; Name: string; vs: string; level: string; logo: string | null };

export const WHO: Record<Persona, Who> = {
  Admiral: { persona: 'Admiral', title: 'Play vs the Admiral', speaker: 'The Admiral', name: 'the Admiral', Name: 'The Admiral', vs: 'vs the Admiral', level: 'Admiral', logo: null },
  Drach: { persona: 'Drach', title: 'Play vs Drachinifel', speaker: 'Drach', name: 'Drach', Name: 'Drach', vs: 'vs Drach', level: 'Drach', logo: '/images/cards/drach-logo-192.webp' },
};

// env is kept in the signature for callers; it no longer gates the persona.
export const resolvePersona = (flag: string | undefined, _env?: string | undefined): Persona =>
  flag === 'Drach' ? 'Drach' : 'Admiral';

export function linesFor(p: Persona, rows: LineRow[]): Record<string, Line> {
  return Object.fromEntries(rows.map((r) => {
    const drach = p === 'Drach' && r.drach && r.drachApprovedBy;
    return [r.id, drach
      ? { text: r.drach!, speaker: WHO.Drach.speaker, pending: false }
      : { text: r.admiral, speaker: WHO.Admiral.speaker, pending: false }];
  }));
}
