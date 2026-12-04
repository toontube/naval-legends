// The Dispatch strip: a typed signal slip in the top bar that shows one battle line at a time (never over the
// cards; a hint or speech bubble takes its slot, but the Log button always stays), a Log popover with the whole game so far, and the screen-reader live regions. Lines arrive through
// `bus.current.post()` from PlayGame, already timed to the combat beat they belong to; this file only paces them.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { admit, dwellMs, plainText, type DispatchIcon, type DispatchLine } from '../../lib/tct/dispatch';

export type DispatchBus = { post: (l: DispatchLine) => void; flush: () => void; reset: () => void };
type Shown = DispatchLine & { id: number };

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
// Single-colour naval glyphs on a 20px grid, one line weight. No national insignia.
const ICON: Record<DispatchIcon, React.ReactElement> = {
  hit: <><path {...P} d="M10 2v4M10 14v4M2 10h4M14 10h4M4.3 4.3l2.8 2.8M12.9 12.9l2.8 2.8M15.7 4.3l-2.8 2.8M7.1 12.9l-2.8 2.8" /><circle cx="10" cy="10" r="1.8" fill="currentColor" /></>,
  miss: <><path {...P} d="M6 15c-2-2-2-5 0-9 2 4 2 7 0 9zM14 15c-2-2-2-5 0-9 2 4 2 7 0 9z" /><path {...P} d="M2 17.5h16" /></>,
  launched: <><path {...P} d="M6 10h9l3-2v4l-3-2M6 8.5h9.5a1.5 1.5 0 0 1 0 3H6a1.5 1.5 0 0 1 0-3z" /><path {...P} d="M1.5 8h2M1 10h2.5M1.5 12h2" /></>,
  torpHit: <><rect {...P} x="7" y="3" width="6" height="12" rx="3" /><path {...P} d="M2 17.5h16M4 15l2-2M16 15l-2-2" /></>,
  evaded: <><path {...P} d="M3 13h8l2-1.5v3L11 13M3 12h8.5M3 14h8.5" /><path {...P} d="M5 8c2-4 8-5 11-1M16 7V3.5M16 7h-3.5" /></>,
  sunk: <><circle cx="10" cy="10" r="9" fill="currentColor" /><path d="M10 4.5v10M7 7h6M5.5 11.5c0 2.5 2 4 4.5 4s4.5-1.5 4.5-4M10 4.5a1.2 1.2 0 1 0 0-.1" fill="none" stroke="#f5efe0" strokeWidth="1.5" strokeLinecap="round" /></>,
  turn: <><path {...P} d="M5 18L13 3M15 18L7 3" /><path d="M13 3l5 1.5-1 3.5-5-1.5zM7 3L2 4.5l1 3.5 5-1.5z" fill="currentColor" /></>,
  played: <><path {...P} d="M4 18V5a2 2 0 0 1 2-2h8l2 2v13z" /><path {...P} d="M7 7h6M7 10h4" /></>,
  move: <path {...P} d="M4 5l5 5-5 5M10 5l5 5-5 5" />,
  hold: <><path {...P} d="M5 18V2.5" /><path d="M5.5 3h10l-3 3.5 3 3.5h-10z" fill="currentColor" /></>,
  win: <path d="M10 2l2.4 5.3 5.6.6-4.2 3.8 1.2 5.6L10 14.5l-5 2.8 1.2-5.6L2 7.9l5.6-.6z" fill="currentColor" />,
};
export const DispatchIconSvg = ({ icon }: { icon: DispatchIcon }) => <svg className="tct-dl-icon" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">{ICON[icon]}</svg>;

const Parts = ({ l }: { l: DispatchLine }) => <>{l.parts.map((p, i) => (typeof p === 'string' ? p : <b key={i} className="ship">{p.ship}</b>))}</>;
// Typewriter length for big lines: 14ms a character, capped at 350ms.
const typeMs = (l: DispatchLine) => (l.tier === 'small' ? 160 : Math.min(350, 14 * plainText(l).length));

export function Dispatch({ bus, fast, covered }: { bus: MutableRefObject<DispatchBus | null>; fast: boolean; covered: boolean }) {
  const [cur, setCur] = useState<Shown | null>(null);
  const [prev, setPrev] = useState<Shown | null>(null);
  const [history, setHistory] = useState<Shown[]>([]);
  const [said, setSaid] = useState<{ id: number; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const r = useRef({ id: 0, waiting: [] as Shown[], dwelling: false, timer: 0, gone: 0, cur: null as Shown | null, fast });
  r.current.fast = fast;

  useEffect(() => {
    const st = r.current;
    const show = (l: Shown) => {
      setPrev(st.cur); st.cur = l; setCur(l);
      clearTimeout(st.gone); st.gone = window.setTimeout(() => setPrev(null), 160);
      st.dwelling = true;
      clearTimeout(st.timer);
      st.timer = window.setTimeout(next, Math.max(dwellMs(l.tier, st.fast), typeMs(l)));
    };
    const next = () => {
      st.dwelling = false;
      const l = st.waiting.shift();
      if (l) show(l);
    };
    bus.current = {
      post: (line) => {
        const l = { ...line, id: ++st.id };
        setHistory((h) => [...h, l].slice(-30));
        if (l.assertive) setSaid({ id: l.id, text: l.assertive });
        if (!st.dwelling) show(l);
        else st.waiting = admit(st.waiting, l).waiting; // skipped lines are already in the history
      },
      flush: () => { const last = st.waiting.pop(); st.waiting = []; if (last) show(last); },
      reset: () => { clearTimeout(st.timer); st.waiting = []; st.dwelling = false; st.cur = null; setCur(null); setPrev(null); setHistory([]); setSaid(null); setOpen(false); },
    };
    return () => { clearTimeout(st.timer); clearTimeout(st.gone); bus.current = null; };
  }, [bus]);

  const close = () => { setOpen(false); btn.current?.focus(); };
  const turns = [...new Set(history.map((l) => l.turn))].reverse();
  const live = history.slice(-10);
  return (
    <div className="tct-dispatch" data-covered={covered ? '' : undefined}>
      <div className="tct-dl-strip" aria-hidden="true" data-side={cur?.side} data-tier={cur?.tier}>
        {prev && <p key={prev.id} className="tct-dl out" data-side={prev.side}><DispatchIconSvg icon={prev.icon} /><span className="tct-dl-text"><Parts l={prev} /></span></p>}
        {cur && <p key={cur.id} className={`tct-dl in ${cur.tier}`} data-side={cur.side} data-icon={cur.icon} style={{ '--type': `${typeMs(cur)}ms`, '--n': plainText(cur).length } as React.CSSProperties}>
          <DispatchIconSvg icon={cur.icon} />
          <span className="tct-dl-text"><Parts l={cur} /><i className="tct-dl-cover" /></span>
          {cur.tier === 'sunk' && <span className="tct-stamp">Sunk</span>}
          <span className="tct-dl-t">T{cur.turn}</span>
        </p>}
      </div>
      <button ref={btn} className="tct-log-btn" aria-expanded={open} aria-controls="tct-log-pop" onClick={() => setOpen((o) => !o)} disabled={!history.length}>
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path {...P} d="M5 3h10v14H5zM8 7h4M8 10h4M8 13h3" /></svg>Log
      </button>
      {open && (
        <div id="tct-log-pop" className="tct-log-pop" role="dialog" aria-label="Battle log" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
          {turns.map((t) => (
            <section key={t}>
              <h3>Turn {t}</h3>
              <ol>{history.filter((l) => l.turn === t).reverse().map((l) => <li key={l.id} data-side={l.side}><DispatchIconSvg icon={l.icon} /><span>{plainText(l)}</span></li>)}</ol>
            </section>
          ))}
          <button className="tct-btn ghost" autoFocus onClick={close}>Close</button>
        </div>
      )}
      <div className="tct-vh" role="log" aria-live="polite" aria-relevant="additions" aria-label="Battle events">{live.map((l) => <p key={l.id}>{plainText(l)}.</p>)}</div>
      <div className="tct-vh" aria-live="assertive">{said && <p key={said.id}>{said.text}</p>}</div>
    </div>
  );
}

// Turn change: a navy band across the middle of the board for TURN_BANNER_MS (the only temporary overlay).
export function TurnBanner({ side, turn }: { side: 'own' | 'enemy'; turn: number }) {
  const t = side === 'own' ? 'Your watch' : 'Enemy watch';
  return (
    <div className="tct-banner" data-side={side} aria-hidden="true">
      <span className="tct-banner-flags"><DispatchIconSvg icon="turn" /></span>
      <span className="tct-banner-t" style={{ '--n': t.length } as React.CSSProperties}>{t}<i className="tct-dl-cover" /></span>
      <small>Turn {turn}</small>
    </div>
  );
}
