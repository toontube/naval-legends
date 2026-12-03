// DRACH_PERSONA flag. Production always shows "the Admiral" until Drachinifel approves in writing.
// "Drach" may be switched on in dev or a Vercel preview to review the swap; his unapproved lines are labelled.
export type Persona = 'Admiral' | 'Drach';
export type LineRow = { id: string; admiral: string; drach?: string; drachApprovedBy?: string | null };
export type Line = { text: string; speaker: string; pending: boolean };

export const resolvePersona = (flag: string | undefined, env: string | undefined): Persona =>
  flag === 'Drach' && env !== 'production' ? 'Drach' : 'Admiral';

export function linesFor(p: Persona, rows: LineRow[]): Record<string, Line> {
  return Object.fromEntries(rows.map((r) => {
    const drach = p === 'Drach' && r.drach;
    return [r.id, drach
      ? { text: r.drach!, speaker: 'Drach', pending: !r.drachApprovedBy }
      : { text: r.admiral, speaker: 'The Admiral', pending: false }];
  }));
}
