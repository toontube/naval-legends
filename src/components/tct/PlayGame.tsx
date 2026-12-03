// "Play vs the Admiral": one React island. All rules live in src/lib/tct; this file only renders state,
// offers the legal actions as buttons and drives the tutorial script and the bot.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apply, legal, newGame, type Action, type GameEvent, type Rng, type State, type Unit } from '../../lib/tct/engine';
import { botAction, type Level } from '../../lib/tct/bot';
import { STEPS, DICE, tutorialStart, sameAction } from '../../lib/tct/tutorial';
import { QUICKSTART, type Faction, type ShipDef } from '../../lib/tct/units';
import { actionLabel, eventText, BAND_NAME, turnHint } from '../../lib/tct/describe';
import { track } from '../../lib/tct/track';
import type { Line } from '../../lib/tct/persona';
import { parseSave, SAVE_KEY as KEY, type Saved } from '../../lib/tct/save';

type Mode = 'menu' | 'setup' | 'tutorial' | 'free';
type Props = { defs: ShipDef[]; lines: Record<string, Line>; ksUrl?: string | null };
const live: Rng = () => Math.random();
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const img = (id: string) => `/images/cards/render/sm/${id}.webp`;

export default function PlayGame({ defs, lines, ksUrl = null }: Props) {
  const [mode, setMode] = useState<Mode>('menu');
  const [game, setGame] = useState<State | null>(null);
  const [step, setStep] = useState(0);
  const [level, setLevel] = useState<Level>('admiral');
  const [log, setLog] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dice = useRef(0);
  const started = useRef(0);
  const ended = useRef(false);
  const gameRef = useRef<State | null>(null); // latest state, so two quick clicks never apply to the same snapshot
  const lock = useRef(false); // one player action or one scripted Admiral turn at a time
  const gen = useRef(0); // bumped when a game is left, cancels a running Admiral script
  const fromTutorial = useRef(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { gameRef.current = game; lock.current = false; }, [game]);

  // Restore a saved free battle once, after hydration (localStorage is browser only). parseSave turns anything
  // old, broken or finished into null, so a bad save means a fresh menu, never a dead island.
  useEffect(() => {
    let s: Saved | null = null;
    try { s = parseSave(localStorage.getItem(KEY), defs); } catch { /* storage blocked */ }
    if (!s) { try { localStorage.removeItem(KEY); localStorage.removeItem('tct-play-v2'); } catch { /* ignore */ } return; }
    setMode(s.mode); setGame(s.game); setLevel(s.level); setLog(s.log); started.current = s.started;
  }, []);
  useEffect(() => {
    try {
      // Only free battles are saved: a tutorial snapshot can land mid Admiral turn and cannot be resumed.
      if (mode === 'free' && game) localStorage.setItem(KEY, JSON.stringify({ v: 3, mode, game, step: 0, dice: 0, level, started: started.current, log } satisfies Saved));
    } catch { /* storage full or blocked: the game still works, it just will not survive a refresh */ }
  }, [mode, game, level, log]);

  // Tutorial dice are scripted so every player sees the same story; free play rolls real dice.
  const rng: Rng = useCallback(() => {
    if (mode !== 'tutorial') return live();
    const face = DICE[dice.current++];
    if (face === undefined) throw new Error('tutorial dice ran out');
    return (face - 1) / 6 + 1e-9;
  }, [mode]);

  const doAction = useCallback((s: State, a: Action): State | null => {
    let r: ReturnType<typeof apply>;
    try { r = apply(s, a, rng); } catch (err) {
      console.error('[tct]', err);
      setError('Something went wrong with this battle. Start a new one from the menu.');
      return null;
    }
    const text = r.events.map((e: GameEvent) => eventText(s, r.state, e, 'A')).filter(Boolean) as string[];
    if (text.length) setLog((l) => [...text.reverse(), ...l].slice(0, 30));
    if (a.t === 'activate') setSel(a.uid);
    if (a.t === 'end') setSel(null);
    gameRef.current = r.state;
    setGame(r.state);
    return r.state;
  }, [rng]);

  const cur = mode === 'tutorial' ? STEPS[step] : undefined;
  const acts = useMemo(() => (game && game.active === 'A' && !busy ? legal(game) : []), [game, busy]);
  const allowed = (a: Action) => (mode === 'tutorial' ? !!cur?.you && sameAction(a, cur.you) : true);

  // In the tutorial, point the player at the ship the next step is about.
  useEffect(() => {
    const y = cur?.you;
    if (y && 'uid' in y) setSel(y.uid);
  }, [cur]);

  function startTutorial() {
    const entry = new URLSearchParams(location.search).get('from') ?? 'direct';
    gen.current++; lock.current = false; setBusy(false); setError(null);
    dice.current = 0; started.current = Date.now(); ended.current = false; fromTutorial.current = true;
    try { localStorage.removeItem(KEY); } catch { /* ignore */ } // a reload mid tutorial returns to the menu, not an old battle
    setGame(tutorialStart(defs)); setStep(0); setLog([]); setSel(null); setMode('tutorial');
    track('tct_tutorial_start', { entry: entry.slice(0, 20) });
    track('tct_tutorial_step', { step: 1 });
  }
  function nextStep() {
    const n = step + 1;
    if (n >= STEPS.length) {
      track('tct_tutorial_complete', { seconds: Math.round((Date.now() - started.current) / 1000), skipped_steps: 0 });
      setMode('free');
      setLog((l) => ['Tutorial complete. Free play: the Admiral now plays by the bot rules.', ...l]);
      return;
    }
    setStep(n);
    track('tct_tutorial_step', { step: n + 1 });
  }
  function startFree(fac: Faction, first: 'A' | 'B' | 'random') {
    const enemy: Faction = fac === 'Allied' ? 'Axis' : 'Allied';
    const f = first === 'random' ? (Math.random() < 0.5 ? 'A' : 'B') : first;
    gen.current++; lock.current = false; setBusy(false); setError(null);
    ended.current = false; started.current = Date.now(); fromTutorial.current = false;
    setGame(newGame(defs, { A: QUICKSTART[fac], B: QUICKSTART[enemy] }, { first: f }));
    setLog([f === 'A' ? 'You move first. 1 resource.' : 'The Admiral moves first.']); setSel(null); setMode('free');
  }
  function onPlayer(a: Action) {
    const g = gameRef.current;
    if (!g || lock.current || g.active !== 'A' || !allowed(a)) return;
    lock.current = true; // released when the new state renders
    if (doAction(g, a) && mode === 'tutorial') nextStep();
  }
  // Admiral's scripted tutorial turn, one action at a time so the log reads like a turn.
  async function runAdmiralScript() {
    const g = gameRef.current;
    if (!g || !cur?.admiral || lock.current) return;
    lock.current = true;
    setBusy(true);
    const mine = gen.current;
    let s: State | null = g;
    for (const a of cur.admiral) {
      if (gen.current !== mine || !s) return; // skipped or restarted mid-script
      s = doAction(s, a);
      lock.current = true;
      await new Promise((r) => setTimeout(r, reduced() ? 120 : 450));
    }
    if (gen.current !== mine || !s) return;
    setBusy(false);
    lock.current = false;
    nextStep();
  }

  useEffect(() => () => { gen.current++; }, []);

  // Free play: the bot takes its turn one action at a time.
  useEffect(() => {
    if (mode !== 'free' || !game || game.winner || game.active !== 'B' || error) return;
    const t = setTimeout(() => doAction(game, botAction(game, level)), reduced() ? 120 : 420);
    return () => clearTimeout(t);
  }, [mode, game, level, doAction, error]);

  useEffect(() => {
    if (!game?.winner || ended.current) return;
    ended.current = true;
    track('tct_game_end', { mode: fromTutorial.current ? 'tutorial' : 'free', result: game.winner.side === 'A' ? 'win' : 'loss', turns: Math.ceil(game.turn / 2) });
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  }, [game]);

  if (mode === 'menu' || mode === 'setup' || !game) {
    return <Menu mode={mode} level={level} setLevel={setLevel} onTutorial={startTutorial} onSetup={() => setMode('setup')} onBack={() => setMode('menu')} onFree={startFree} />;
  }

  const you = game.units.filter((u) => u.side === 'A');
  const selUnit = game.units.find((u) => u.uid === sel);
  const unitActs = acts.filter((a) => 'uid' in a && a.uid === sel);
  const playActs = acts.filter((a) => a.t === 'play');
  const line = cur ? lines[cur.line] : undefined;
  const yourTurn = game.active === 'A' && !game.winner;
  const hint = turnHint(game);
  const endHot = (mode === 'tutorial' && cur?.you?.t === 'end') || (mode !== 'tutorial' && yourTurn && hint.endTurn);

  return (
    <div className="tct" data-mode={mode} data-bar={game.winner ? undefined : ''}>
      {error && <p className="tct-error" role="alert">{error} <button className="tct-btn" onClick={() => { gen.current++; try { localStorage.removeItem(KEY); } catch { /* ignore */ } setError(null); setMode('menu'); setGame(null); }}>Back to the menu</button></p>}
      <div className="tct-status" role="status">
        <span><b>{yourTurn ? 'Your turn' : game.winner ? 'Battle over' : "Admiral's turn"}</b></span>
        <span>Turn {game.turn}</span>
        <span aria-label={`${yourTurn ? game.resources : 0} resources left`}>Resources <b>{yourTurn ? game.resources : '-'}</b></span>
        {game.hold.A > 0 && <span className="tct-warn">You hold the enemy Long {game.hold.A}/2</span>}
        {game.hold.B > 0 && <span className="tct-warn">The Admiral holds your Long {game.hold.B}/2</span>}
      </div>

      {line && (
        <section className="tct-speech" aria-live="polite" aria-label={`${line.speaker} says`}>
          <div className="tct-avatar" aria-hidden="true">{line.speaker === 'Drach' ? 'D' : 'A'}</div>
          <div>
            <p className="tct-speaker">{line.speaker} {line.pending && <span className="tct-pending">Pending Drach approval</span>}</p>
            <p>{line.text}</p>
            <div className="tct-row">
              {cur?.admiral && <button className="tct-btn primary" onClick={runAdmiralScript} disabled={busy}>{busy ? 'The Admiral is playing...' : 'Continue'}</button>}
              {!cur?.admiral && !cur?.you && <button className="tct-btn primary" onClick={nextStep}>{step === STEPS.length - 1 ? 'Play on' : 'Continue'}</button>}
              <span className="tct-step">Step {step + 1} of {STEPS.length}</span>
              <button className="tct-btn ghost" onClick={() => { gen.current++; setBusy(false); setMode('setup'); setGame(null); }}>Skip tutorial</button>
            </div>
          </div>
        </section>
      )}

      <div className="tct-board" aria-label="Rangebands">
        {([3, 2, 1, 0] as const).map((b) => (
          <section key={b} className={`tct-band ${b >= 2 ? 'enemy' : 'own'}`} aria-label={BAND_NAME[b]}>
            <h3>{BAND_NAME[b]}</h3>
            <div className="tct-units">
              {game.units.filter((u) => u.band === b).map((u) => (
                <UnitToken key={u.uid} s={game} u={u} selected={u.uid === sel} onSelect={() => setSel(u.uid)}
                  target={acts.find((a) => a.t === 'fire' && a.target === u.uid && a.uid === sel && allowed(a))} onFire={onPlayer} />
              ))}
              {game.salvos.filter((v) => v.band === b).map((v) => (
                <span key={v.id} className={`tct-salvo ${v.side === 'A' ? 'own' : 'enemy'}`}>{v.side === 'A' ? 'Your' : 'Enemy'} torpedoes x{v.count}</span>
              ))}
            </div>
          </section>
        ))}
      </div>

      {game.winner ? (
        <WinPanel won={game.winner.side === 'A'} how={game.winner.how} turns={Math.ceil(game.turn / 2)} ksUrl={ksUrl}
          onRematch={() => setMode('setup')} onTutorial={startTutorial} />
      ) : (
        <div className="tct-controls">
          <section aria-label="Selected ship" className="tct-panel">
            {selUnit ? (
              <>
                <h3>{game.defs[selUnit.id].name} <small>{selUnit.side === 'A' ? 'yours' : 'enemy'}, {selUnit.hp}/{game.defs[selUnit.id].hp} health, SPD {game.defs[selUnit.id].spd}</small></h3>
                {selUnit.side === 'A' && unitActs.length === 0 && <p className="tct-hint">{selUnit.playedTurn === game.turn ? 'Arrived this turn: it can act next turn.' : selUnit.active ? 'Done for this turn.' : yourTurn ? 'Not enough resources to activate.' : 'Wait for your turn.'}</p>}
                <div className="tct-row wrap">
                  {unitActs.map((a) => (
                    <button key={JSON.stringify(a)} className={`tct-btn ${mode === 'tutorial' && allowed(a) ? 'primary pulse' : ''}`} disabled={!allowed(a)} onClick={() => onPlayer(a)}>{actionLabel(game, a)}</button>
                  ))}
                </div>
              </>
            ) : <p className="tct-hint">No ship selected.</p>}
          </section>
          <section aria-label="Your hand" className="tct-panel">
            <h3>Your hand</h3>
            <div className="tct-hand">
              {game.hand.A.length === 0 && <p className="tct-hint">Empty: your whole fleet is at sea.</p>}
              {game.hand.A.map((id) => {
                const a = playActs.find((p) => p.t === 'play' && p.id === id);
                const ok = !!a && allowed(a);
                return (
                  <button key={id} className={`tct-card ${ok && mode === 'tutorial' ? 'pulse' : ''}`} disabled={!ok} onClick={() => a && onPlayer(a)}
                    aria-label={`Play ${game.defs[id].name}, cost ${game.defs[id].cost}`}>
                    <img src={img(id)} alt="" width={96} height={134} loading="lazy" />
                    <span>{game.defs[id].name}<br /><small>Cost {game.defs[id].cost}</small></span>
                  </button>
                );
              })}
            </div>
          </section>
          {/* Pinned to the viewport bottom so End turn is never below the fold. */}
          <div className="tct-actionbar" role="region" aria-label="Turn actions">
            {yourTurn && !selUnit && <p className="tct-hint">{hint.text}</p>}
            <div className="tct-row">
              <button className={`tct-btn ${endHot ? 'primary' : ''} ${mode === 'tutorial' && endHot ? 'pulse' : ''}`} disabled={!yourTurn || busy || !allowed({ t: 'end' })} onClick={() => onPlayer({ t: 'end' })}>End turn</button>
              {mode === 'free' && <button className="tct-btn ghost" onClick={() => { if (confirm('Leave this battle?')) { try { localStorage.removeItem(KEY); } catch { /* ignore */ } setMode('menu'); setGame(null); } }}>New battle</button>}
            </div>
          </div>
        </div>
      )}

      <section className="tct-log" aria-label="Battle log">
        <h3>Battle log</h3>
        <ol aria-live="polite">{log.slice(0, 8).map((l, i) => <li key={`${log.length}-${i}`}>{l}</li>)}</ol>
      </section>
    </div>
  );
}

function UnitToken({ s, u, selected, onSelect, target, onFire }: { s: State; u: Unit; selected: boolean; onSelect: () => void; target?: Action; onFire: (a: Action) => void }) {
  const d = s.defs[u.id];
  const pct = Math.max(0, (u.hp / d.hp) * 100);
  return (
    <div className={`tct-unit ${u.side === 'A' ? 'own' : 'enemy'} ${selected ? 'sel' : ''}`}>
      <button className="tct-unit-btn" onClick={onSelect} aria-pressed={selected} aria-label={`${d.name}, ${u.side === 'A' ? 'yours' : 'enemy'}, health ${u.hp} of ${d.hp}`}>
        <img src={img(u.id)} alt="" width={72} height={100} />
        <span className="tct-name">{d.name}</span>
        <span className="tct-hp" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
        <span className="tct-hpnum">{u.hp}/{d.hp}{u.active ? ' · active' : ''}</span>
      </button>
      {target && <button className="tct-btn fire" onClick={() => onFire(target)}>Fire {target.t === 'fire' && target.weapon === 'sec' ? 'secondary' : 'main'}</button>}
    </div>
  );
}

function Menu({ mode, level, setLevel, onTutorial, onSetup, onBack, onFree }: {
  mode: Mode; level: Level; setLevel: (l: Level) => void; onTutorial: () => void; onSetup: () => void; onBack: () => void; onFree: (f: Faction, first: 'A' | 'B' | 'random') => void;
}) {
  const [fac, setFac] = useState<Faction>('Allied');
  const [first, setFirst] = useState<'A' | 'B' | 'random'>('random');
  if (mode !== 'setup') {
    return (
      <div className="tct tct-menu">
        <div className="tct-row wrap">
          <button className="tct-btn primary big" onClick={onTutorial}>Start the tutorial <small>about 5 minutes</small></button>
          <button className="tct-btn big" onClick={onSetup}>Free battle vs the Admiral</button>
        </div>
        <p className="tct-hint">Quickstart fleets: USS Iowa, HMS Belfast and USS Fletcher against Bismarck, Prinz Eugen and Yukikaze. Ability cards are not in this version.</p>
      </div>
    );
  }
  return (
    <form className="tct tct-menu" onSubmit={(e) => { e.preventDefault(); onFree(fac, first); }}>
      <fieldset><legend>Your fleet</legend>
        {(['Allied', 'Axis'] as Faction[]).map((f) => <label key={f}><input type="radio" name="fac" checked={fac === f} onChange={() => setFac(f)} /> {f} <small>({QUICKSTART[f].length} ships)</small></label>)}
      </fieldset>
      <fieldset><legend>Who moves first</legend>
        {([['random', 'Toss a coin'], ['A', 'You'], ['B', 'The Admiral']] as const).map(([v, t]) => <label key={v}><input type="radio" name="first" checked={first === v} onChange={() => setFirst(v)} /> {t}</label>)}
      </fieldset>
      <fieldset><legend>The Admiral plays as</legend>
        <label><input type="radio" name="lvl" checked={level === 'cadet'} onChange={() => setLevel('cadet')} /> Cadet <small>(picks targets at random)</small></label>
        <label><input type="radio" name="lvl" checked={level === 'admiral'} onChange={() => setLevel('admiral')} /> Admiral <small>(goes for the kill)</small></label>
      </fieldset>
      <div className="tct-row"><button className="tct-btn primary big" type="submit">Start battle</button><button type="button" className="tct-btn ghost" onClick={onBack}>Back</button></div>
    </form>
  );
}

function WinPanel({ won, how, turns, ksUrl, onRematch, onTutorial }: { won: boolean; how: string; turns: number; ksUrl: string | null; onRematch: () => void; onTutorial: () => void }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle');
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('sending');
    try {
      const r = await fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), source: 'tct-play' }) });
      if (!r.ok) throw new Error(String(r.status));
      setState('ok');
      track('tct_signup', { context: won ? 'win' : 'loss' });
    } catch { setState('err'); }
  }
  return (
    <section className="tct-win" aria-labelledby="tct-win-h">
      <h2 id="tct-win-h" ref={ref} tabIndex={-1}>{won ? 'You beat the Admiral.' : 'The Admiral wins this time.'}</h2>
      <p>{how === 'hold-long' ? (won ? 'You held the enemy Long band' : 'The Admiral held your Long band') : (won ? 'You sank the whole enemy fleet' : 'The Admiral sank your whole fleet')} after {turns} turns each.</p>
      <div className="tct-row wrap">
        <button className="tct-btn primary" onClick={onRematch}>{won ? 'Play again' : 'Rematch'}</button>
        <button className="tct-btn ghost" onClick={onTutorial}>Replay the tutorial</button>
        {ksUrl && <a className="tct-btn" href={ksUrl} onClick={() => track('tct_ks_click', { context: won ? 'win' : 'loss' })}>Follow on Kickstarter</a>}
      </div>
      {state === 'ok' ? <p role="status">Thanks. We will email you when TIN CANS &amp; TITANS launches.</p> : (
        <form className="tct-signup" onSubmit={submit}>
          <label htmlFor="tct-email">Get launch news for the printed game</label>
          <div className="tct-row">
            <input id="tct-email" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="tct-btn primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending...' : 'Notify me'}</button>
          </div>
          {state === 'err' && <p role="alert">That did not go through. Please try again.</p>}
        </form>
      )}
    </section>
  );
}
