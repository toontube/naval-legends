// Opponent badge for the play page: an original drawing, no photo or likeness of any person.
// Brass ring, navy field. Drach: a stencil "D". Admiral: an anchor. One 64-unit grid, so it stays crisp at 32-64px.
import type { Persona, Who } from '../../lib/tct/persona';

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

// The opponent's portrait at the top of the table. The image comes only from the persona config (who.logo), which is
// null unless the persona resolved to Drach (never in production). Without a logo: the original anchor badge.
export function Portrait({ who, size = 56, className = 'tct-portrait' }: { who: Who; size?: number; className?: string }) {
  if (who.logo) return <img className={className} src={who.logo} alt={who.speaker} width={size} height={size} decoding="async" />;
  return <PersonaBadge className={className} persona={who.persona} label={who.speaker} size={size} />;
}

// Your portrait: a neutral brass officer's cap badge (original drawing, same 64-unit grid as the opponent badge).
export function PlayerBadge({ size = 48, className = 'tct-portrait' }: { size?: number; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="You">
      <circle cx="32" cy="32" r="31" fill={BRASS} />
      <circle cx="32" cy="32" r="31" fill="none" stroke="#7a5c24" strokeWidth="2" />
      <circle cx="32" cy="32" r="25" fill={NAVY} />
      {/* cap crown, band and peak */}
      <path d="M15 31c0-7 8-11 17-11s17 4 17 11l-3 4H18z" fill={BRASS} />
      <rect x="18" y="35" width="28" height="5" rx="1.5" fill="#7a5c24" />
      <path d="M18 40h28c-2 5-7 7-14 7s-12-2-14-7z" fill="#05080c" opacity=".85" />
      {/* cap badge: a small star on the crown */}
      <path d="M32 23.5l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill={NAVY} />
    </svg>
  );
}
