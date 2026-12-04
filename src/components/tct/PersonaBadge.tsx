// Opponent badge for the play page: an original drawing, no photo or likeness of any person.
// Brass ring, navy field. Drach: a stencil "D". Admiral: an anchor. One 64-unit grid, so it stays crisp at 32-64px.
import type { Persona } from '../../lib/tct/persona';

const BRASS = '#c9a45c';
const NAVY = '#0f1d33';

export default function PersonaBadge({ persona, label, className, size = 40 }: { persona: Persona; label: string; className?: string; size?: number }) {
  return (
    <svg className={className} viewBox="0 0 64 64" width={size} height={size} role="img" aria-label={label}>
      <circle cx="32" cy="32" r="31" fill={BRASS} />
      <circle cx="32" cy="32" r="31" fill="none" stroke="#7a5c24" strokeWidth="2" />
      <circle cx="32" cy="32" r="25" fill={NAVY} />
      <circle cx="32" cy="32" r="22.5" fill="none" stroke={BRASS} strokeWidth="1.2" opacity=".7" />
      {persona === 'Drach' ? (
        <g fill={BRASS}>
          {/* stencil D: the bar and the bowl are separate pieces with a bridge gap between them */}
          <rect x="20" y="17" width="7" height="30" />
          <path d="M29.5 17H33a15 15 0 0 1 0 30h-3.5v-6.5H33a8.5 8.5 0 0 0 0-17h-3.5z" />
        </g>
      ) : (
        <g fill="none" stroke={BRASS} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="32" cy="17.5" r="3.2" />
          <path d="M32 21v26M24 26h16M19.5 37a12.5 11 0 0 0 25 0" />
          <path d="M16.5 40l3-3.5 3.5 2.5M47.5 40l-3-3.5-3.5 2.5" />
        </g>
      )}
    </svg>
  );
}
