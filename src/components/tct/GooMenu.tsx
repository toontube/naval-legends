// Tap your selected ship: its orders (Move / Fire / Torpedo, or Activate first) spring out of it as a gooey menu.
// Springs: the "roll" pair (380 / 24) from src/scripts/spring.ts, as a CSS linear() easing. The orders rail stays
// on screen, so this is a shortcut, never the only way. A real menu: arrow keys, Home/End, Escape, focus returns.
import { useEffect, useMemo, useRef } from 'react';
import type { Action } from '../../lib/tct/engine';
import { SPRINGS, springLinear } from '../../scripts/spring';

export type GooKind = 'activate' | 'move' | 'fire' | 'torp';
const LABEL: Record<GooKind, string> = { activate: 'Activate', move: 'Move', fire: 'Fire', torp: 'Torpedo' };
const ORDER: GooKind[] = ['activate', 'move', 'fire', 'torp'];
const ROLL = springLinear(...SPRINGS.roll);

export function GooMenu({ acts, anchor, onPick, onClose }: { acts: Action[]; anchor: { x: number; y: number }; onPick: (k: GooKind) => void; onClose: () => void }) {
  const kinds = useMemo(() => ORDER.filter((k) => acts.some((a) => a.t === k)), [acts]);
  const box = useRef<HTMLDivElement>(null);
  const items = () => [...(box.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]') ?? [])];
  useEffect(() => { items()[0]?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    // A press outside the menu closes it; a press on the ship itself is left to the ship's own toggle.
    const away = (e: PointerEvent) => { const t = e.target as Element; if (!box.current?.contains(t) && !t.closest?.('[aria-haspopup=menu]')) onClose(); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [onClose]);
  const onKey = (e: React.KeyboardEvent) => {
    const list = items(), i = list.indexOf(document.activeElement as HTMLButtonElement);
    const go = (n: number) => { e.preventDefault(); list[(n + list.length) % list.length]?.focus({ preventScroll: true }); };
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
    else if (e.key === 'Tab') onClose();
  };
  // Fan the items over the ship: an arc from -60 to +60 degrees (one item sits straight up).
  const n = kinds.length;
  return (
    <div className="tct-goo" ref={box} role="menu" aria-label="Orders for this ship" onKeyDown={onKey}
      style={{ left: anchor.x, top: anchor.y, '--goo-ease': ROLL.easing, '--goo-ms': `${ROLL.ms}ms` } as React.CSSProperties}>
      <svg className="tct-goo-defs" width="0" height="0" aria-hidden="true" focusable="false">
        <filter id="tct-goo-f"><feGaussianBlur in="SourceGraphic" stdDeviation="7" result="b" />
          <feColorMatrix in="b" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" /></filter>
      </svg>
      <span className="tct-goo-blob" aria-hidden="true">
        <i className="tct-goo-core" />
        {kinds.map((k, i) => <i key={k} style={arc(i, n)} />)}
      </span>
      {kinds.map((k, i) => (
        <button key={k} role="menuitem" className={`tct-goo-item ${k}`} style={arc(i, n)} onClick={() => onPick(k)}>{LABEL[k]}</button>
      ))}
    </div>
  );
}

function arc(i: number, n: number): React.CSSProperties {
  const deg = n === 1 ? 0 : -60 + (120 * i) / (n - 1);
  const r = 62, rad = (deg * Math.PI) / 180;
  return { '--gx': `${Math.round(Math.sin(rad) * r)}px`, '--gy': `${Math.round(-Math.cos(rad) * r)}px`, '--gi': i } as React.CSSProperties;
}
