// DRACH_PERSONA flag. Production always shows "the Admiral" until Drachinifel approves in writing.
// "Drach" may be switched on in dev or a Vercel preview to review the swap; his unapproved lines are labelled.
// Every opponent name on the play page comes from WHO below; tests fail on a hard-coded name elsewhere.
export type Persona = 'Admiral' | 'Drach';
export type LineRow = { id: string; admiral: string; drach?: string; drachApprovedBy?: string | null };
export type Line = { text: string; speaker: string; pending: boolean };
// name: mid-sentence ("You beat the Admiral."); Name: sentence start ("The Admiral wins."); vs: after "Free battle".
// logo: the opponent portrait image. Only Drach has one (his real logo, already on the site's trust strip); it renders
// only when the persona resolves to Drach, which resolvePersona never allows in production. Admiral: the anchor badge.
export type Who = { persona: Persona; title: string; speaker: string; name: string; Name: string; vs: string; level: string; logo: string | null };

export const WHO: Record<Persona, Who> = {
  Admiral: { persona: 'Admiral', title: 'Play vs the Admiral', speaker: 'The Admiral', name: 'the Admiral', Name: 'The Admiral', vs: 'vs the Admiral', level: 'Admiral', logo: null },
  Drach: { persona: 'Drach', title: 'Play with Drachinifel', speaker: 'Drach', name: 'Drach', Name: 'Drach', vs: 'with Drach', level: 'Drach', logo: '/images/cards/drach-logo-192.webp' },
};

export const resolvePersona = (flag: string | undefined, env: string | undefined): Persona =>
  flag === 'Drach' && env !== 'production' ? 'Drach' : 'Admiral';

export function linesFor(p: Persona, rows: LineRow[]): Record<string, Line> {
  return Object.fromEntries(rows.map((r) => {
    const drach = p === 'Drach' && r.drach;
    return [r.id, drach
      ? { text: r.drach!, speaker: WHO.Drach.speaker, pending: !r.drachApprovedBy }
      : { text: r.admiral, speaker: WHO.Admiral.speaker, pending: false }];
  }));
}
