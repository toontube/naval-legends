// "Play vs the Admiral": one React island. All rules live in src/lib/tct; this file only renders state,
// offers the legal actions as buttons and drives the tutorial script and the bot.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { apply, legal, newGame, type Action, type GameEvent, type Rng, type State, type Unit } from '../../lib/tct/engine';
import { botAction, type Level } from '../../lib/tct/bot';
import { STEPS, DICE, tutorialStart, sameAction } from '../../lib/tct/tutorial';
import { QUICKSTART, type Faction, type ShipDef } from '../../lib/tct/units';
import { actionLabel, eventText, BAND_NAME, turnHint } from '../../lib/tct/describe';
import { track } from '../../lib/tct/track';
import { reachOf } from '../../lib/tct/ui';
import { dropBands, dropPlan, flagships, handCurve, swayDelay, type Drag } from '../../lib/tct/feel';
import { Feel } from './feel';
import type { Line, Who } from '../../lib/tct/persona';
import PersonaBadge from './PersonaBadge';
import { parseSave, SAVE_KEY as KEY, type Saved } from '../../lib/tct/save';

type Mode = 'menu' | 'setup' | 'tutorial' | 'free';
type Props = { defs: ShipDef[]; lines: Record<string, Line>; who: Who; ksUrl?: string | null };
const live: Rng = () => Math.random();
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const img = (id: string) => `/images/cards/render/sm/${id}.webp`;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
type Speed = 'normal' | 'fast';
const SPEED_KEY = 'tct-speed';
// Pause between the Admiral's actions, after the previous action's animation has played.
const botPause = (speed: Speed) => (reduced() ? 120 : speed === 'fast' ? 140 : 420);

export default function PlayGame({ defs, lines, who, ksUrl = null }: Props) {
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
  // What the last action did, straight from the engine's events: one line in the dock (the board animates it).
  const [fx, setFx] = useState<{ text: string[]; side?: 'A' | 'B' }>({ text: [] });
  const root = useRef<HTMLDivElement>(null);
  const fxLayer = useRef<HTMLDivElement>(null);
  const feel = useRef<Feel | null>(null);
  const [dragBandsOn, setDragBandsOn] = useState<number[] | null>(null);
  const [speed, setSpeedState] = useState<Speed>('normal');
  const [endShown, setEndShown] = useState(false);
  // The drag hooks live on a long-lived Feel instance; they read the latest render through these refs.
  const allowRef = useRef<(a: Action) => boolean>(() => false);
  const planRef = useRef<(plan: Action[]) => void>(() => {});
  useEffect(() => { try { if (localStorage.getItem(SPEED_KEY) === 'fast') setSpeedState('fast'); } catch { /* ignore */ } }, []);
  const setSpeed = (s: Speed) => { setSpeedState(s); try { localStorage.setItem(SPEED_KEY, s); } catch { /* ignore */ } };
  // One Feel per board element: created when the board mounts, measured after every commit.
  useLayoutEffect(() => {
    const r = root.current, l = fxLayer.current;
    if (!r || !l) { feel.current?.destroy(); feel.current = null; return; }
    if (feel.current?.root !== r) {
      feel.current?.destroy();
      feel.current = new Feel(r, l, {
        bands: (d: Drag) => {
          const g = gameRef.current;
          return g && g.active === 'A' && !lock.current ? dropBands(g, d, allowRef.current) : [];
        },
        drop: (d: Drag, b) => {
          const g = gameRef.current;
          const plan = g && !lock.current ? dropPlan(g, d, b, allowRef.current) : null;
          if (plan) planRef.current(plan);
          return !!plan;
        },
        highlight: (b) => setDragBandsOn(b),
      });
    }
    feel.current.fast = speed === 'fast';
    feel.current.sync();
  });
  useEffect(() => () => { feel.current?.destroy(); feel.current = null; }, []);
  const wantFocus = useRef(false); // set when a screen or step opens; the next render focuses its main control
  const navigated = useRef(false); // the menu only takes focus when the player came back to it, not on page load
  useEffect(() => {
    if (!wantFocus.current || !root.current) return;
    // Only ever the screen's main control: never fall back to Skip or New battle, which leave the game.
    // If it is disabled right now (the Admiral is moving), the flag stays set until it is enabled.
    const el = root.current.querySelector<HTMLElement>('[data-primary]:not(:disabled)');
    if (el) { wantFocus.current = false; el.focus({ preventScroll: true }); }
  });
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
    const text = r.events.map((e: GameEvent) => eventText(s, r.state, e, 'A', who.Name)).filter(Boolean) as string[];
    feel.current?.capture(r.events); // snapshot positions before the new state renders; the beats play after it
    // One side's actions build up in the dock (the Admiral's whole turn stays readable); a new side starts afresh.
    setFx((f) => ({ side: s.active,
      text: f.side === s.active ? [...f.text, ...text].slice(-3) : text.length ? text : f.text }));
    if (text.length) setLog((l) => [...[...text].reverse(), ...l].slice(0, 30));
    if (r.events.some((e) => e.e === 'turn' && e.side === 'A')) wantFocus.current = true;
    if (a.t === 'activate') setSel(a.uid);
    if (a.t === 'end') setSel(null);
    gameRef.current = r.state;
    setGame(r.state);
    return r.state;
  }, [rng, who]);

  const cur = mode === 'tutorial' ? STEPS[step] : undefined;
  const acts = useMemo(() => (game && game.active === 'A' && !busy ? legal(game) : []), [game, busy]);
  const allowed = (a: Action) => (mode === 'tutorial' ? !!cur?.you && sameAction(a, cur.you) : true);

  // In the tutorial, point the player at the ship the next step is about.
  useEffect(() => {
    const y = cur?.you;
    if (y && 'uid' in y) setSel(y.uid);
  }, [cur]);
  // Keep the selected ship on screen. On a phone the dock covers the bottom of the board, so leave room for it.
  useEffect(() => {
    const r = root.current;
    if (!r || !sel) return;
    const dock = r.querySelector<HTMLElement>('.tct-dock');
    r.style.setProperty('--tct-dock-h', dock && getComputedStyle(dock).bottom === '0px' ? `${dock.offsetHeight}px` : '0px');
    r.querySelector('.tct-unit.sel')?.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
  }, [sel, step, mode]);

  function startTutorial() {
    const entry = new URLSearchParams(location.search).get('from') ?? 'direct';
    gen.current++; lock.current = false; setBusy(false); setError(null);
    dice.current = 0; started.current = Date.now(); ended.current = false; fromTutorial.current = true;
    try { localStorage.removeItem(KEY); } catch { /* ignore */ } // a reload mid tutorial returns to the menu, not an old battle
    setGame(tutorialStart(defs)); setStep(0); setLog([]); setSel(null); setMode('tutorial'); setFx({ text: [] });
    openBoard();
    track('tct_tutorial_start', { entry: entry.slice(0, 20) });
    track('tct_tutorial_step', { step: 1 });
  }
  // A new game screen: bring the board under the nav and focus its first control.
  function openBoard() {
    navigated.current = true; wantFocus.current = true;
    requestAnimationFrame(() => root.current?.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }));
  }
  function toMenu(m: 'menu' | 'setup') { navigated.current = true; setMode(m); }
  function nextStep() {
    wantFocus.current = true;
    const n = step + 1;
    if (n >= STEPS.length) {
      track('tct_tutorial_complete', { seconds: Math.round((Date.now() - started.current) / 1000), skipped_steps: 0 });
      setMode('free');
      setLog((l) => [`Tutorial complete. Free play: ${who.name} now plays by the bot rules.`, ...l]);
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
    setLog([f === 'A' ? 'You move first. 1 resource.' : `${who.Name} moves first.`]); setSel(null); setMode('free'); setFx({ text: [] });
    openBoard();
  }
  // One player order: a button press is one action; a drag can be two (activate, then move).
  function runPlan(plan: Action[]) {
    const g = gameRef.current;
    if (!g || lock.current || g.active !== 'A' || !plan.length || !plan.every(allowed)) return;
    lock.current = true; // released when the new state renders
    wantFocus.current = true;
    let s: State | null = g;
    for (const a of plan) s = s && doAction(s, a);
    if (s && mode === 'tutorial') nextStep();
  }
  const onPlayer = (a: Action) => runPlan([a]);
  planRef.current = runPlan;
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
      await feel.current?.idle();
      await sleep(botPause(speed));
    }
    if (gen.current !== mine || !s) return;
    setBusy(false);
    lock.current = false;
    nextStep();
  }

  useEffect(() => () => { gen.current++; }, []);

  // Free play: the bot takes its turn one action at a time, each after the last one's animation has played.
  useEffect(() => {
    if (mode !== 'free' || !game || game.winner || game.active !== 'B' || error) return;
    let on = true;
    (async () => {
      await feel.current?.idle();
      await sleep(botPause(speed));
      if (on && gameRef.current === game) doAction(game, botAction(game, level));
    })();
    return () => { on = false; };
  }, [mode, game, level, doAction, error, speed]);
  // The end screen waits for the last shot and sinking to play out.
  useEffect(() => {
    if (!game?.winner) { setEndShown(false); return; }
    let on = true;
    (async () => { await feel.current?.idle(); await sleep(reduced() ? 0 : 300); if (on) setEndShown(true); })();
    return () => { on = false; };
  }, [game?.winner]);

  useEffect(() => {
    if (!game?.winner || ended.current) return;
    ended.current = true;
    track('tct_game_end', { mode: fromTutorial.current ? 'tutorial' : 'free', result: game.winner.side === 'A' ? 'win' : 'loss', turns: Math.ceil(game.turn / 2) });
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  }, [game]);

  if (mode === 'menu' || mode === 'setup' || !game) {
    return <Menu who={who} mode={mode} focus={navigated.current} level={level} setLevel={setLevel} onTutorial={startTutorial} onSetup={() => toMenu('setup')} onBack={() => toMenu('menu')} onFree={startFree} />;
  }

  const you = game.units.filter((u) => u.side === 'A');
  const selUnit = game.units.find((u) => u.uid === sel);
  const unitActs = acts.filter((a) => 'uid' in a && a.uid === sel);
  const playActs = acts.filter((a) => a.t === 'play');
  const line = cur ? lines[cur.line] : undefined;
  const yourTurn = game.active === 'A' && !game.winner;
  const tut = mode === 'tutorial';
  // Built from the legal actions, so the dock never suggests an impossible move; when nothing is playable End turn is the way on.
  const hint = yourTurn ? turnHint(game) : { text: `${who.Name} is moving.`, endTurn: false };
  // Where the selected ship may go and what it may hit (in the tutorial: only what this step asks for).
  const reach = reachOf(acts.filter(allowed), sel);
  allowRef.current = (a: Action) => game.active === 'A' && !game.winner && !busy && allowed(a);
  const flags = flagships(game);
  const canAct = (uid: string) => acts.some((a) => 'uid' in a && a.uid === uid && allowed(a));
  // The one control a keyboard or gamepad player lands on when this screen or turn opens.
  const firstShip = you.find((u) => u.uid !== sel && canAct(u.uid));
  const firstCard = playActs.find(allowed);
  const primary = tut ? 'step'
    : unitActs.some(allowed) ? 'act'
    : firstShip ? `ship:${firstShip.uid}`
    : firstCard && firstCard.t === 'play' ? `card:${firstCard.id}` : 'end';
  const leave = (m: 'menu' | 'setup') => { gen.current++; setBusy(false); try { localStorage.removeItem(KEY); } catch { /* ignore */ } setError(null); setGame(null); toMenu(m); };
  const onKey = (e: React.KeyboardEvent) => { if (e.key === 'Escape' && sel && !tut) { setSel(null); wantFocus.current = true; } };

  return (
    <div className="tct" data-mode={mode} ref={root} onKeyDown={onKey}>
      {error && <p className="tct-error" role="alert">{error} <button className="tct-btn" data-primary onClick={() => leave('menu')}>Back to the menu</button></p>}
      <div className="tct-status">
        <span><b>{yourTurn ? 'Your turn' : game.winner ? 'Battle over' : `${who.Name}'s turn`}</b></span>
        <span>Turn {game.turn}</span>
        <span>Resources <b>{yourTurn ? game.resources : '-'}</b></span>
        <button className="tct-btn ghost tct-speed" aria-pressed={speed === 'fast'} onClick={() => setSpeed(speed === 'fast' ? 'normal' : 'fast')}>Speed: {speed}</button>
        {game.hold.A > 0 && <span className="tct-warn"><span aria-hidden="true">⚑ </span>You hold the enemy Long {game.hold.A}/2</span>}
        {game.hold.B > 0 && <span className="tct-warn"><span aria-hidden="true">⚠ </span>{who.Name} holds your Long {game.hold.B}/2</span>}
      </div>

      <div className="tct-main">
        <div className="tct-board" role="group" aria-label="Rangebands, enemy side at the top">
          {([3, 2, 1, 0] as const).map((b) => {
            const canMove = reach.bands.includes(b);
            const drop = dragBandsOn?.includes(b);
            return (
              <section key={b} data-band={b} className={`tct-band ${b >= 2 ? 'enemy' : 'own'} ${canMove ? 'reach' : ''} ${drop ? 'drop' : ''}`} aria-label={`${BAND_NAME[b]}${canMove ? ', the selected ship can move here' : ''}`}>
                <h3>{BAND_NAME[b]}{canMove && <span className="tct-reach-tag"> · can move here</span>}</h3>
                <div className="tct-units">
                  {game.units.filter((u) => u.band === b).map((u) => (
                    <UnitToken key={u.uid} s={game} u={u} selected={u.uid === sel} flag={flags.has(u.uid)}
                      ready={u.side === 'A' && yourTurn && canAct(u.uid)} primary={primary === `ship:${u.uid}`}
                      onSelect={() => { setSel(u.uid); if (u.side === 'A' && canAct(u.uid)) wantFocus.current = true; }}
                      target={reach.targets.includes(u.uid) ? acts.find((a) => a.t === 'fire' && a.target === u.uid && a.uid === sel && allowed(a)) : undefined} onFire={onPlayer} />
                  ))}
                  {game.salvos.filter((v) => v.band === b).map((v) => (
                    <span key={v.id} className={`tct-salvo ${v.side === 'A' ? 'own' : 'enemy'}`} data-feel={`salvo:${v.id}`} data-sway="" style={{ '--sway': `${swayDelay(v.id)}s` } as React.CSSProperties}>
                      <span className="tct-vis"><span className="tct-face"><i className="tct-wake" aria-hidden="true" />{v.side === 'A' ? 'Your' : 'Enemy'} torpedoes x{v.count}</span></span>
                    </span>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {!game.winner && (
          <aside className="tct-dock" aria-label="Orders">
            <p className="tct-result" aria-live="polite">{fx.text.join(' ')}</p>
            {line && (
              <section className="tct-speech" aria-label={`${line.speaker} says`}>
                <PersonaBadge className="tct-avatar" persona={line.speaker === who.speaker ? who.persona : 'Admiral'} label={line.speaker} />
                <div>
                  <p className="tct-speaker">{line.speaker} {line.pending && <span className="tct-pending">Pending {who.speaker} approval</span>} <span className="tct-step">Step {step + 1} of {STEPS.length}</span>
                    <button className="tct-btn ghost tct-skip" onClick={() => leave('setup')}>Skip tutorial</button></p>
                  <p aria-live="polite">{line.text}</p>
                  <div className="tct-row wrap">
                    {cur?.you && <button className="tct-btn primary" data-primary disabled={busy || !yourTurn} onClick={() => onPlayer(cur.you!)}>{actionLabel(game, cur.you)}</button>}
                    {cur?.admiral && <button className="tct-btn primary" data-primary onClick={runAdmiralScript} disabled={busy}>{busy ? `${who.Name} is playing...` : 'Continue'}</button>}
                    {!cur?.admiral && !cur?.you && <button className="tct-btn primary" data-primary onClick={nextStep}>{step === STEPS.length - 1 ? 'Play on' : 'Continue'}</button>}
                  </div>
                </div>
              </section>
            )}
            {!tut && (
              <section aria-label="Selected ship" className="tct-command">
                {selUnit ? (
                  <>
                    <h3>{game.defs[selUnit.id].name} <small>{selUnit.side === 'A' ? 'yours' : 'enemy'}, {selUnit.hp}/{game.defs[selUnit.id].hp} health, SPD {game.defs[selUnit.id].spd}</small></h3>
                    {selUnit.side === 'A' && unitActs.length === 0 && <p className="tct-hint">{selUnit.playedTurn === game.turn ? 'Arrived this turn: it can act next turn.' : selUnit.active ? 'Done for this turn.' : yourTurn ? 'Not enough resources to activate.' : 'Wait for your turn.'}</p>}
                    {unitActs.length > 0 && <div className="tct-row wrap">
                      {unitActs.map((a, i) => (
                        <button key={JSON.stringify(a)} className={`tct-btn ${i === 0 ? 'primary' : ''}`} data-primary={primary === 'act' && i === 0 ? '' : undefined} onClick={() => onPlayer(a)}>{actionLabel(game, a)}</button>
                      ))}
                    </div>}
                  </>
                ) : <p className="tct-hint">{hint.text}</p>}
                <div className="tct-row wrap">
                  <button className={`tct-btn ${hint.endTurn ? 'primary' : ''}`} data-primary={primary === 'end' ? '' : undefined} disabled={!yourTurn || busy} onClick={() => onPlayer({ t: 'end' })}>End turn</button>
                  <button className="tct-btn ghost" onClick={() => { if (confirm('Leave this battle?')) leave('menu'); }}>New battle</button>
                </div>
              </section>
            )}
          </aside>
        )}

        {game.winner && endShown && (
          <WinPanel who={who} won={game.winner.side === 'A'} how={game.winner.how} turns={Math.ceil(game.turn / 2)} ksUrl={ksUrl}
            onRematch={() => leave('setup')} onTutorial={startTutorial} />
        )}

        {!game.winner && (
          <section aria-label="Your hand" className="tct-panel tct-handbox">
            <h3>Your hand <small>tap a card, or drag it onto your Long</small></h3>
            <div className="tct-hand">
              {game.hand.A.length === 0 && <p className="tct-hint">Empty: your whole fleet is at sea.</p>}
              {game.hand.A.map((id, i) => {
                const a = playActs.find((p) => p.t === 'play' && p.id === id);
                const ok = !!a && allowed(a);
                const c = handCurve(i, game.hand.A.length);
                return (
                  <button key={id} className="tct-card" disabled={!ok} onClick={() => a && onPlayer(a)}
                    data-feel={`card:${id}`} data-drag={ok ? '' : undefined} data-rot={c.rot} data-y={c.y}
                    data-primary={primary === `card:${id}` ? '' : undefined} aria-label={`Play ${game.defs[id].name}, cost ${game.defs[id].cost}`}>
                    <span className="tct-vis"><span className={`tct-face ${ok && tut ? 'pulse' : ''}`}>
                      <span className="tct-foil" aria-hidden="true" />
                      <img src={img(id)} alt="" width={96} height={134} loading="lazy" draggable={false} />
                      <span className="tct-card-name">{game.defs[id].name}<small>Cost {game.defs[id].cost}</small></span>
                    </span></span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="tct-log" aria-label="Battle log">
          <h3>Battle log</h3>
          <ol>{log.slice(0, 8).map((l, i) => <li key={`${log.length}-${i}`}>{l}</li>)}</ol>
        </section>
      </div>
      <div className="tct-fx" ref={fxLayer} aria-hidden="true" />
    </div>
  );
}

function UnitToken({ s, u, selected, ready, primary, flag, onSelect, target, onFire }: {
  s: State; u: Unit; selected: boolean; ready: boolean; primary: boolean; flag: boolean; onSelect: () => void; target?: Action; onFire: (a: Action) => void;
}) {
  const d = s.defs[u.id];
  const pct = Math.max(0, (u.hp / d.hp) * 100);
  const own = u.side === 'A';
  // Tapping an enemy in range fires at it (the Fire button below does the same for keyboard and screen readers).
  return (
    <div className={`tct-unit ${own ? 'own' : 'enemy'} ${selected ? 'sel' : ''} ${target ? 'tgt' : ''}`}>
      <button className="tct-unit-btn" onClick={target ? () => onFire(target) : onSelect} aria-pressed={selected} data-primary={primary ? '' : undefined}
        data-feel={`ship:${u.uid}`} data-sway="" style={{ '--sway': `${swayDelay(u.uid)}s` } as React.CSSProperties} data-foil={flag ? '' : undefined} data-drag={ready ? '' : undefined}
        aria-label={`${d.name}, ${own ? 'yours' : 'enemy'}, health ${u.hp} of ${d.hp}${flag ? ', flagship' : ''}${u.active ? ', active' : ''}${ready ? ', ready to act' : ''}${target ? ', in range, press to fire' : ''}`}>
        <span className="tct-vis"><span className="tct-face">
          <span className="tct-foil" aria-hidden="true" />
          <span className="tct-side" aria-hidden="true">{selected ? '▶ Selected' : own ? 'Yours' : 'Enemy'}</span>
          <img src={img(u.id)} alt="" width={72} height={100} draggable={false} />
          <span className="tct-name">{d.name}</span>
          <span className="tct-hp" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
          <span className="tct-hpnum" aria-hidden="true">{u.hp}/{d.hp}{u.active ? ' · active' : ready ? ' · ready' : ''}</span>
        </span></span>
      </button>
      {target && <button className="tct-btn fire" onClick={() => onFire(target)} aria-label={`Fire ${target.t === 'fire' && target.weapon === 'sec' ? 'secondary' : 'main battery'} at ${d.name}`}><span aria-hidden="true">⌖</span> Fire</button>}
    </div>
  );
}

function Menu({ who, mode, focus, level, setLevel, onTutorial, onSetup, onBack, onFree }: {
  who: Who; mode: Mode; focus: boolean; level: Level; setLevel: (l: Level) => void; onTutorial: () => void; onSetup: () => void; onBack: () => void; onFree: (f: Faction, first: 'A' | 'B' | 'random') => void;
}) {
  const [fac, setFac] = useState<Faction>('Allied');
  const [first, setFirst] = useState<'A' | 'B' | 'random'>('random');
  const box = useRef<HTMLDivElement & HTMLFormElement>(null);
  // Each menu screen focuses its first control when the player arrives (not on page load, which would steal focus).
  useEffect(() => {
    if (!focus) return;
    box.current?.querySelector<HTMLElement>('input:checked, button')?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: 'nearest' });
  }, [mode, focus]);
  if (mode !== 'setup') {
    return (
      <div className="tct tct-menu" ref={box}>
        <div className="tct-row wrap">
          <button className="tct-btn primary big" onClick={onTutorial}>Start the tutorial <small>about 5 minutes</small></button>
          <button className="tct-btn big" onClick={onSetup}>Free battle {who.vs}</button>
        </div>
        <p className="tct-hint">Quickstart fleets: USS Iowa, HMS Belfast and USS Fletcher against Bismarck, Prinz Eugen and Yukikaze. Ability cards are not in this version.</p>
      </div>
    );
  }
  return (
    <form className="tct tct-menu" ref={box} onSubmit={(e) => { e.preventDefault(); onFree(fac, first); }} onKeyDown={(e) => { if (e.key === 'Escape') onBack(); }}>
      <fieldset><legend>Your fleet</legend>
        {(['Allied', 'Axis'] as Faction[]).map((f) => <label key={f}><input type="radio" name="fac" checked={fac === f} onChange={() => setFac(f)} /> {f} <small>({QUICKSTART[f].length} ships)</small></label>)}
      </fieldset>
      <fieldset><legend>Who moves first</legend>
        {([['random', 'Toss a coin'], ['A', 'You'], ['B', who.Name]] as const).map(([v, t]) => <label key={v}><input type="radio" name="first" checked={first === v} onChange={() => setFirst(v)} /> {t}</label>)}
      </fieldset>
      <fieldset><legend>{who.Name} plays as</legend>
        <label><input type="radio" name="lvl" checked={level === 'cadet'} onChange={() => setLevel('cadet')} /> Cadet <small>(picks targets at random)</small></label>
        <label><input type="radio" name="lvl" checked={level === 'admiral'} onChange={() => setLevel('admiral')} /> {who.level} <small>(goes for the kill)</small></label>
      </fieldset>
      <div className="tct-row"><button className="tct-btn primary big" type="submit">Start battle</button><button type="button" className="tct-btn ghost" onClick={onBack}>Back</button></div>
    </form>
  );
}

function WinPanel({ who, won, how, turns, ksUrl, onRematch, onTutorial }: { who: Who; won: boolean; how: string; turns: number; ksUrl: string | null; onRematch: () => void; onTutorial: () => void }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle');
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []); // the end screen opens on its main choice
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
    <section className={`tct-win ${won ? 'won' : 'lost'}`} aria-labelledby="tct-win-h">
      {won && <span className="tct-flags" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties} />)}</span>}
      <h2 id="tct-win-h">{won ? `You beat ${who.name}.` : `${who.Name} wins this time.`}</h2>
      <p id="tct-win-p">{how === 'hold-long' ? (won ? 'You held the enemy Long band' : `${who.Name} held your Long band`) : (won ? 'You sank the whole enemy fleet' : `${who.Name} sank your whole fleet`)} after {turns} turns each.</p>
      <div className="tct-row wrap">
        <button className="tct-btn primary" ref={ref} aria-describedby="tct-win-h tct-win-p" onClick={onRematch}>{won ? 'Play again' : 'Rematch'}</button>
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
