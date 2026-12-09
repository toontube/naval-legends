// "Play vs the Admiral": one React island. All rules live in src/lib/tct; this file only renders state, offers the
// legal actions (drag, tap, buttons, keyboard) and drives the onboarding missions and the bot.
// When a match starts the island becomes a full-viewport table (docs/tct-play-v2-hearthstone-notes.md): opponent at
// the top, four fixed-height rangebands, your portrait, resources and hand fan at the bottom, END TURN on the right.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { apply, legal, newGame, resourcesFor, type Action, type GameEvent, type Rng, type State, type Unit } from '../../lib/tct/engine';
import { botAction, type Level } from '../../lib/tct/bot';
import { MISSIONS, mission, sameAction, IDLE_HINT_MS, type MissionId } from '../../lib/tct/tutorial';
import type { ShipDef } from '../../lib/tct/units';
import type { Fleet, FleetId } from '../../lib/tct/fleets';
import type { SpecialDef } from '../../lib/tct/specials';
import { actionLabel, dispatchLine, eventText, BAND_NAME, turnHint } from '../../lib/tct/describe';
import type { DispatchLine } from '../../lib/tct/dispatch';
import { Dispatch, TurnBanner, type DispatchBus } from './Dispatch';
import { track } from '../../lib/tct/track';
import { reachOf } from '../../lib/tct/ui';
import { dropBands, dropPlan, flagships, handCurve, swayDelay, type Drag } from '../../lib/tct/feel';
import { handKeys, unitStats } from '../../lib/tct/ui';
import { fitRow, hoverInspects, inspectSide, tableLayout, tableVars, type Table } from '../../lib/tct/layout';
import { Feel, type Cue } from './feel';
import type { Line, Who } from '../../lib/tct/persona';
import { Portrait, PlayerBadge } from './PersonaBadge';
import { parseSave, serializeSave, SAVE_KEY as KEY, type Saved } from '../../lib/tct/save';
import { EMPTY_TALLY, summary, tally, unitsBefore, type Tally } from '../../lib/tct/endgame';
import { EndPanel } from './EndPanel';
import { GooMenu, type GooKind } from './GooMenu';
const TUT_DONE_KEY = 'tct-tutorial-done';

type Mode = 'menu' | 'setup' | 'mission' | 'free';
type Props = { defs: ShipDef[]; specials?: SpecialDef[]; fleets: Fleet[]; lines: Record<string, Line>; who: Who; ksUrl?: string | null };
type Inspect = { id: string; uid?: string; play?: Action; hover?: boolean; side?: 'left' | 'right' } | null;
type Bubble = { text: string; mine: boolean; pending: boolean } | null; // mine: spoken by the opponent (tail to portrait)
const live: Rng = () => Math.random();
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = () => typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
const canHover = () => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
const img = (id: string) => `/images/cards/render/sm/${id}.webp`;
const bigImg = (id: string) => `/images/cards/render/${id}.webp`;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
type Speed = 'normal' | 'fast';
const SPEED_KEY = 'tct-speed';
const botPause = (speed: Speed) => (reduced() ? 120 : speed === 'fast' ? 140 : 420);
const INSPECT_HOVER_MS = 450;
const LONG_PRESS_INSPECT = 550;

function useTable(on: boolean): Table {
  const [t, setT] = useState<Table>(() => tableLayout(1440, 900));
  useLayoutEffect(() => {
    if (!on) return;
    const read = () => setT(tableLayout(window.innerWidth, window.innerHeight));
    read();
    addEventListener('resize', read);
    return () => removeEventListener('resize', read);
  }, [on]);
  return t;
}

export default function PlayGame({ defs, specials = [], fleets, lines, who, ksUrl = null }: Props) {
  const [mode, setMode] = useState<Mode>('menu');
  const [game, setGame] = useState<State | null>(null);
  const [mid, setMid] = useState<MissionId | null>(null); // the onboarding mission being played, if any
  const [step, setStep] = useState(0);
  const [celebrate, setCelebrate] = useState<MissionId | null>(null);
  const [level, setLevel] = useState<Level>('admiral');
  const [log, setLog] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inspect, setInspect] = useState<Inspect>(null);
  const [bubble, setBubble] = useState<Bubble>(null);
  const [kills, setKills] = useState<Tally>(EMPTY_TALLY); // who sank whom: kill marks and the end-screen MVP
  const [goo, setGoo] = useState<string | null>(null); // uid whose Move / Fire / Torpedo menu is open
  const [kind, setKind] = useState<GooKind | null>(null); // orders filtered to one kind, picked from that menu
  const [leaving, setLeaving] = useState(false); // in-game "Leave this battle?" confirm (replaces window.confirm)
  const dice = useRef(0);
  const started = useRef(0);
  const ended = useRef(false);
  const gameRef = useRef<State | null>(null);
  const lock = useRef(false);
  const gen = useRef(0);
  const [error, setError] = useState<string | null>(null);
  // Dispatch lines wait in `feed` until the combat beat they describe hits (wait: that beat's kind), then post in order.
  const bus = useRef<DispatchBus | null>(null);
  const feed = useRef<{ line: DispatchLine; wait: Cue['kind'] | null }[]>([]);
  const [banner, setBanner] = useState<{ side: 'own' | 'enemy'; turn: number } | null>(null);
  const pump = useCallback(() => { const f = feed.current; while (f.length && f[0].wait === null) bus.current?.post(f.shift()!.line); }, []);
  const resetDispatch = () => { feed.current = []; bus.current?.reset(); setBanner(null); };
  const root = useRef<HTMLDivElement>(null);
  const fxLayer = useRef<HTMLDivElement>(null);
  const feel = useRef<Feel | null>(null);
  const [dragBandsOn, setDragBandsOn] = useState<number[] | null>(null);
  const [speed, setSpeedState] = useState<Speed>('normal');
  const [endShown, setEndShown] = useState(false);
  const allowRef = useRef<(a: Action) => boolean>(() => false);
  const planRef = useRef<(plan: Action[]) => void>(() => {});
  const playing = mode === 'mission' || mode === 'free';
  const table = useTable(playing);
  useEffect(() => { try { if (localStorage.getItem(SPEED_KEY) === 'fast') setSpeedState('fast'); } catch { /* ignore */ } }, []);
  const setSpeed = (s: Speed) => { setSpeedState(s); try { localStorage.setItem(SPEED_KEY, s); } catch { /* ignore */ } };
  // The table owns the viewport while a match runs: the page behind it does not scroll.
  useEffect(() => {
    if (!playing) return;
    document.documentElement.classList.add('tct-lock');
    return () => document.documentElement.classList.remove('tct-lock');
  }, [playing]);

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
        targets: (d: Drag) => {
          const g = gameRef.current;
          if (!g || d.kind !== 'ship' || g.active !== 'A' || lock.current) return [];
          return reachOf(legal(g).filter(allowRef.current), d.uid).targets;
        },
        fire: (d: Drag, uid) => {
          const g = gameRef.current;
          if (!g || d.kind !== 'ship' || lock.current) return false;
          const a = legal(g).find((x) => x.t === 'fire' && x.uid === d.uid && x.target === uid && allowRef.current(x));
          if (a) planRef.current([a]);
          return !!a;
        },
        highlight: (b) => setDragBandsOn(b),
      });
    }
    feel.current.fast = speed === 'fast';
    feel.current.onBeat = (cue, phase) => {
      if (cue.kind === 'turn') setBanner(phase === 'start' ? { side: cue.side === 'A' ? 'own' : 'enemy', turn: gameRef.current?.turn ?? 0 } : null);
      if (phase !== 'impact') return;
      const it = feed.current.find((x) => x.wait === cue.kind);
      if (it) it.wait = null;
      pump();
    };
    feel.current.onSkip = () => bus.current?.flush();
    feel.current.sync();
  });
  useEffect(() => () => { feel.current?.destroy(); feel.current = null; }, []);
  const wantFocus = useRef(false);
  const navigated = useRef(false);
  useEffect(() => {
    if (!wantFocus.current || !root.current) return;
    const el = root.current.querySelector<HTMLElement>('[data-primary]:not(:disabled)');
    if (el) { wantFocus.current = false; el.focus({ preventScroll: true }); }
  });
  useEffect(() => { gameRef.current = game; lock.current = false; }, [game]);

  // Restore a saved free battle once, after hydration. Missions 1 and 2 are scripted and never saved or resumed.
  useEffect(() => {
    let s: Saved | null = null;
    try { s = parseSave(localStorage.getItem(KEY), defs, specials); } catch { /* storage blocked */ }
    if (!s) { try { localStorage.removeItem(KEY); localStorage.removeItem('tct-play-v2'); } catch { /* ignore */ } return; }
    setMode(s.mode); setGame(s.game); setLevel(s.level); setLog(s.log); setKills(s.tally); started.current = s.started;
  }, []);
  useEffect(() => {
    try {
      if (mode === 'free' && game) localStorage.setItem(KEY, serializeSave({ game, level, started: started.current, log, tally: kills }));
    } catch { /* storage full or blocked */ }
  }, [mode, game, level, log, kills]);

  const m = mid ? mission(mid) : undefined;
  const scripted = mode === 'mission' && !!m && !m.free;
  const scriptedRef = useRef(scripted);
  scriptedRef.current = scripted;
  const rng: Rng = useCallback(() => {
    if (!scripted || !m) return live();
    const face = m.dice[dice.current++];
    if (face === undefined) throw new Error('mission dice ran out');
    return (face - 1) / 6 + 1e-9;
  }, [scripted, m]);

  const say = useCallback((id: string) => {
    const l = lines[id];
    if (!l) return;
    // Only lines written for this opponent appear in their speech bubble; neutral fallbacks show as a hint.
    setBubble({ text: l.text, mine: l.speaker === who.speaker, pending: l.pending });
  }, [lines, who]);

  const doAction = useCallback((s: State, a: Action): State | null => {
    let r: ReturnType<typeof apply>;
    try { r = apply(s, a, rng); } catch (err) {
      console.error('[tct]', err);
      setError('Something went wrong with this battle. Start a new one from the menu.');
      return null;
    }
    const text = r.events.map((e: GameEvent) => eventText(s, r.state, e, 'A', who.Name)).filter(Boolean) as string[];
    const f = feel.current;
    f?.capture(r.events);
    const lines = r.events.map((e) => dispatchLine(s, r.state, e, 'A', who.Name)).filter((l): l is DispatchLine => !!l);
    const items = lines.map((line) => ({ line, wait: f ? line.cue : null }));
    feed.current.push(...items);
    pump();
    // Safety net: once this action's beats are done, nothing of it waits any longer.
    if (f && items.some((x) => x.wait)) f.idle().then(() => { items.forEach((x) => { x.wait = null; }); pump(); });
    setKills((k) => tally(k, r.events, unitsBefore(s)));
    if (text.length) setLog((l) => [...[...text].reverse(), ...l].slice(0, 30));
    if (r.events.some((e) => e.e === 'turn' && e.side === 'A')) wantFocus.current = true;
    if (a.t === 'activate') setSel(a.uid);
    // A ship whose last order is spent drops its orders panel, so on phones it stops covering the hand.
    else if ('uid' in a && r.state.active === 'A' && !legal(r.state).some((x) => 'uid' in x && x.uid === a.uid)) setSel((v) => (v === a.uid ? null : v));
    if (a.t === 'end') setSel(null);
    setGoo(null); setKind(null);
    // Free play: a sinking gets a short opponent line (only lines written for this opponent are shown).
    if (!scriptedRef.current && !r.state.winner) {
      const sunk = r.events.filter((e) => e.e === 'sunk').map((e) => s.units.find((u) => e.e === 'sunk' && u.uid === e.uid)?.side);
      const id = sunk.includes('B') ? 'react-sunk-mine' : sunk.includes('A') ? 'react-sunk-yours' : null;
      if (id && lines[id]?.speaker === who.speaker) say(id);
    }
    gameRef.current = r.state;
    setGame(r.state);
    return r.state;
  }, [rng, who, lines, say, pump]);

  const cur = scripted ? m!.steps[step] : undefined;
  const acts = useMemo(() => (game && game.active === 'A' && !busy ? legal(game) : []), [game, busy]);
  const allowed = (a: Action) => (scripted ? !!cur?.you && sameAction(a, cur.you) : true);

  useEffect(() => { const y = cur?.you; if (y && 'uid' in y) setSel(y.uid); }, [cur]);
  useEffect(() => { if (cur) say(cur.line); }, [cur, say]);

  function startMission(id: MissionId) {
    const ms = mission(id);
    gen.current++; lock.current = false; setBusy(false); setError(null); setCelebrate(null); setInspect(null);
    dice.current = 0; ended.current = false; if (id === 1) started.current = Date.now();
    try { localStorage.removeItem(KEY); } catch { /* ignore */ } // a reload mid mission returns to the menu
    setMid(id); setStep(0); setLog([]); setSel(null); setKills(EMPTY_TALLY); setGoo(null); setKind(null); setLeaving(false); resetDispatch(); setBubble(null);
    setGame(ms.start(defs));
    if (ms.free) { setLevel('cadet'); setMode('free'); say(ms.intro!); } else setMode('mission');
    navigated.current = true; wantFocus.current = true;
    if (id === 1) track('tct_tutorial_start', { entry: (new URLSearchParams(location.search).get('from') ?? 'direct').slice(0, 20) });
    track('tct_tutorial_step', { step: id * 10 + 1 });
  }
  function toMenu(md: 'menu' | 'setup') { navigated.current = true; setMode(md); }
  function nextStep() {
    wantFocus.current = true;
    const n = step + 1;
    if (!m || n >= m.steps.length) return; // the last step ends in a win; the celebrate screen takes over
    setStep(n);
    track('tct_tutorial_step', { step: m.id * 10 + n + 1 });
  }
  function startFree(id: FleetId, first: 'A' | 'B' | 'random') {
    const mine = fleets.find((x) => x.id === id)!, enemy = fleets.find((x) => x.id === mine.vs)!;
    const f = first === 'random' ? (Math.random() < 0.5 ? 'A' : 'B') : first;
    gen.current++; lock.current = false; setBusy(false); setError(null); setMid(null); setCelebrate(null); setBubble(null);
    ended.current = false; started.current = Date.now();
    setGame(newGame(defs, { A: mine.cards, B: enemy.cards }, { first: f, rng: live, specials }));
    setLog([f === 'A' ? 'You move first.' : `${who.Name} moves first.`]); setSel(null); setKills(EMPTY_TALLY); setGoo(null); setKind(null); setLeaving(false); setMode('free'); resetDispatch();
    navigated.current = true; wantFocus.current = true;
  }
  function runPlan(plan: Action[]) {
    const g = gameRef.current;
    if (!g || lock.current || g.active !== 'A' || !plan.length || !plan.every(allowed)) return;
    lock.current = true;
    wantFocus.current = true;
    setInspect(null);
    let s: State | null = g;
    for (const a of plan) s = s && doAction(s, a);
    if (s && scripted && !s.winner) nextStep();
  }
  const onPlayer = (a: Action) => runPlan([a]);
  planRef.current = runPlan;
  async function runAdmiralScript() {
    const g = gameRef.current;
    if (!g || !cur?.admiral || lock.current) return;
    lock.current = true;
    setBusy(true);
    const mine = gen.current;
    let s: State | null = g;
    for (const a of cur.admiral) {
      if (gen.current !== mine || !s) return;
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

  // Free play (and mission 3): the bot takes its turn one action at a time, each after the last one's animation.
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
  // Mission 3: a hint only after IDLE_HINT_MS without input on your turn.
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    setIdle(false);
    if (mid !== 3 || mode !== 'free' || !game || game.winner || game.active !== 'A') return;
    let t = window.setTimeout(() => setIdle(true), IDLE_HINT_MS);
    const reset = () => { setIdle(false); clearTimeout(t); t = window.setTimeout(() => setIdle(true), IDLE_HINT_MS); };
    const r = root.current;
    r?.addEventListener('pointerdown', reset); r?.addEventListener('keydown', reset);
    return () => { clearTimeout(t); r?.removeEventListener('pointerdown', reset); r?.removeEventListener('keydown', reset); };
  }, [mid, mode, game]);
  useEffect(() => {
    if (!game?.winner) { setEndShown(false); return; }
    let on = true;
    (async () => { await feel.current?.idle(); await sleep(reduced() ? 0 : 300); if (on) setEndShown(true); })();
    return () => { on = false; };
  }, [game?.winner]);
  useEffect(() => {
    if (!game?.winner || ended.current) return;
    ended.current = true;
    const won = game.winner.side === 'A';
    track('tct_game_end', { mode: mid ? 'tutorial' : 'free', result: won ? 'win' : 'loss', turns: Math.ceil(game.turn / 2) });
    if (mid && won) {
      setCelebrate(mid);
      say(mission(mid).done);
      if (mid === 3) { try { localStorage.setItem(TUT_DONE_KEY, '1'); } catch { /* ignore */ } }
      if (mid === 3) track('tct_tutorial_complete', { seconds: Math.round((Date.now() - started.current) / 1000), skipped_steps: 0 });
    } else if (mode === 'free') { const id = won ? 'react-win' : 'react-loss'; if (lines[id]?.speaker === who.speaker) say(id); }
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  }, [game]);

  // Long-press (touch) on a ship opens the inspect view; feel.ts's drag never fires for a finger that does not move.
  const press = useRef<{ t: number; x: number; y: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    const el = (e.target as Element).closest<HTMLElement>('[data-inspect]');
    if (!el) return;
    const [id, uid] = el.dataset.inspect!.split('|');
    press.current = { x: e.clientX, y: e.clientY, t: window.setTimeout(() => { setInspect({ id, uid }); press.current = null; }, LONG_PRESS_INSPECT) };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) { clearTimeout(p.t); press.current = null; }
  };
  const onPointerUp = () => { if (press.current) { clearTimeout(press.current.t); press.current = null; } };
  const hoverT = useRef(0);
  const hoverIn = (id: string, uid?: string) => (e: React.PointerEvent) => {
    if (!hoverInspects(e.pointerType, canHover())) return;
    clearTimeout(hoverT.current);
    const r = e.currentTarget.getBoundingClientRect();
    const side = inspectSide(uid ? 'ship' : 'hand', r.left + r.width / 2, window.innerWidth);
    hoverT.current = window.setTimeout(() => setInspect((i) => (i && !i.hover ? i : { id, uid, hover: true, side })), INSPECT_HOVER_MS);
  };
  // Keyboard focus shows the same hover inspect (not a mouse click or a tap, which select the ship).
  const focusIn = (id: string, uid?: string) => (e: React.FocusEvent) => {
    if (!e.currentTarget.matches(':focus-visible')) return;
    const r = e.currentTarget.getBoundingClientRect();
    const side = inspectSide(uid ? 'ship' : 'hand', r.left + r.width / 2, window.innerWidth);
    setInspect((i) => (i && !i.hover ? i : { id, uid, hover: true, side }));
  };
  const hoverOut = () => { clearTimeout(hoverT.current); setInspect((i) => (i?.hover ? null : i)); };

  if (!playing || !game) {
    return <Menu who={who} mode={mode === 'setup' ? 'setup' : 'menu'} focus={navigated.current} level={level} setLevel={setLevel}
      onTutorial={() => startMission(1)} onSetup={() => toMenu('setup')} onBack={() => toMenu('menu')} onFree={startFree} fleets={fleets} />;
  }

  const you = game.units.filter((u) => u.side === 'A');
  const selUnit = game.units.find((u) => u.uid === sel);
  const allUnitActs = acts.filter((a) => 'uid' in a && a.uid === sel && allowed(a));
  const unitActs = kind ? allUnitActs.filter((a) => gooKind(a) === kind) : allUnitActs;
  const playActs = acts.filter((a) => a.t === 'play');
  const yourTurn = game.active === 'A' && !game.winner;
  const hint = yourTurn ? turnHint(game) : { text: `${who.Name} is moving.`, endTurn: false };
  const reach = reachOf(acts.filter(allowed), sel);
  allowRef.current = (a: Action) => game.active === 'A' && !game.winner && !busy && allowed(a);
  const flags = flagships(game);
  const canAct = (uid: string) => acts.some((a) => 'uid' in a && a.uid === uid && allowed(a));
  const firstShip = you.find((u) => u.uid !== sel && canAct(u.uid));
  const firstCard = playActs.find(allowed);
  // The one thing to do now. In a mission: the step's action. Otherwise the first useful control.
  const cue = cur?.you ? cueOf(cur.you) : cur ? 'step' : idle && yourTurn ? (hint.endTurn ? 'end' : firstShip ? `ship:${firstShip.uid}` : firstCard?.t === 'play' ? `card:${firstCard.id}` : null) : null;
  const primary = cur ? (cur.you ? (cur.you.t === 'end' ? 'end' : cur.you.t === 'play' || cur.you.t === 'fire' ? cueOf(cur.you) : 'act') : 'step')
    : unitActs.length ? 'act'
    : firstShip ? `ship:${firstShip.uid}`
    : firstCard && firstCard.t === 'play' ? `card:${firstCard.id}` : 'end';
  const endGlow = yourTurn && !busy && (hint.endTurn || cue === 'end');
  const leave = (md: 'menu' | 'setup') => { gen.current++; setLeaving(false); setBusy(false); try { localStorage.removeItem(KEY); } catch { /* ignore */ } setError(null); setGame(null); setMid(null); setCelebrate(null); setInspect(null); toMenu(md); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    if (inspect) { setInspect(null); return; }
    if (leaving) { setLeaving(false); return; }
    if (goo) return; // the menu handles its own Escape and returns focus to the ship
    if (sel && !scripted) { setSel(null); wantFocus.current = true; }
  };
  const idleBubble: Bubble = idle && yourTurn ? { text: hint.text, mine: false, pending: false } : null;
  const shown = idleBubble ?? bubble;
  const total = Math.max(resourcesFor(game.turn, game.round), game.resources); // a resource card can lift this turn above the round value
  const hand = fitRow(Math.max(200, (table.compact ? window.innerWidth - 170 : Math.min(window.innerWidth - 520, 1100))), game.hand.A.length, table.handW, 8);
  const handKey = handKeys(game.hand.A);
  const cardPlay = (id: string) => playActs.find((p) => p.t === 'play' && p.id === id);
  const modal = !!inspect && !inspect.hover; // the background is inert while the inspect dialog is open
  // A kind with one action runs it; with several it filters the orders rail to that kind and focuses the first.
  const pickKind = (k: GooKind) => {
    const of = allUnitActs.filter((a) => gooKind(a) === k);
    if (of.length === 1) { onPlayer(of[0]); return; }
    setKind(k); wantFocus.current = true;
  };
  const mLabel = m ? `Mission ${m.id} of ${MISSIONS.length}: ${m.title}` : null;

  return (
    <div className="tct tct-table" data-mode={mode} data-tut={mid ?? undefined} ref={root} onKeyDown={onKey}
      style={tableVars(table) as React.CSSProperties} data-compact={table.compact ? '' : undefined} data-layout={table.cols ? 'cols' : 'rows'} data-stats={table.stats}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      role="region" aria-label={`${who.title}: battle table`}>
      <header className="tct-top" inert={modal}>
        <button className="tct-btn ghost tct-exit" onClick={() => { if (mid) leave('menu'); else setLeaving(true); }} aria-expanded={mid ? undefined : leaving} aria-label={mid ? 'Skip the tutorial and go to the menu' : 'Leave the battle and go to the menu'}>
          <span aria-hidden="true">☰</span><span className="tct-exit-t">{mid ? 'Skip' : 'Menu'}</span>
        </button>
        <div className="tct-opp">
          <Portrait who={who} size={table.compact ? 40 : 46} />
          <span className="tct-opp-name">{who.speaker}{game.active === 'B' && !game.winner && <span className="tct-thinking" aria-hidden="true"> ...</span>}</span>
        </div>
        <div className={`tct-say ${shown?.mine ? 'mine' : 'hint'}`} aria-live="polite">
          {shown && <>
            {!shown.mine && <span className="tct-say-tag">Hint</span>}
            <span className="tct-say-text">{shown.text}</span>
            {cur && !cur.you && <button className={`tct-btn primary tct-continue ${cue === 'step' ? 'cue' : ''}`} data-primary={primary === 'step' ? '' : undefined}
              disabled={busy} onClick={cur.admiral ? runAdmiralScript : nextStep}>{busy ? `${who.Name} is playing...` : 'Continue'}</button>}
          </>}
        </div>
        <Dispatch bus={bus} fast={speed === 'fast'} covered={!!shown} />
        <div className="tct-meta">
          {mLabel && <span className="tct-mission">{mLabel}</span>}
          <span>Round {game.round}</span>
          {game.hold.A > 0 && <span className="tct-warn"><span aria-hidden="true">⚑ </span>You hold their Long {game.hold.A}/2</span>}
          {game.hold.B > 0 && <span className="tct-warn"><span aria-hidden="true">⚠ </span>{who.Name} holds your Long {game.hold.B}/2</span>}
          {!scripted && <button className="tct-btn ghost tct-speed" aria-pressed={speed === 'fast'} onClick={() => setSpeed(speed === 'fast' ? 'normal' : 'fast')}>Speed: {speed}</button>}
        </div>
      </header>
      {leaving && <LeaveConfirm onLeave={() => leave('menu')} onStay={() => setLeaving(false)} />}
      {error && <p className="tct-error" role="alert">{error} <button className="tct-btn" data-primary onClick={() => leave('menu')}>Back to the menu</button></p>}

      <div className="tct-mid" inert={modal}>
        <div className="tct-board" role="group" aria-label={table.cols ? 'Rangebands, your side on the left' : 'Rangebands, enemy side at the top'}>
          {([3, 2, 1, 0] as const).map((b) => {
            const canMove = reach.bands.includes(b);
            const drop = dragBandsOn?.includes(b);
            const cueBand = cue === `band:${b}`;
            return (
              <section key={b} data-band={b} className={`tct-band ${b >= 2 ? 'enemy' : 'own'} ${canMove ? 'reach' : ''} ${drop ? 'drop' : ''} ${cueBand ? 'cue' : ''}`} aria-label={`${BAND_NAME[b]}${canMove ? ', the selected ship can move here' : ''}`}>
                <h2>{BAND_NAME[b]}{canMove && <span className="tct-reach-tag"> · can move here</span>}</h2>
                <div className="tct-units">
                  {game.units.filter((u) => u.band === b).map((u) => (
                    <UnitToken key={u.uid} s={game} u={u} selected={u.uid === sel} kills={kills.kills[u.uid]?.length ?? 0}
                      open={goo === u.uid} onMenuClose={() => setGoo(null)}
                      canMenu={u.uid === sel && u.side === 'A' && !scripted && allUnitActs.length > 0}
                      onMenuOpen={() => setGoo(u.uid)} flag={flags.has(u.uid)} cue={cue === `ship:${u.uid}`}
                      ready={u.side === 'A' && yourTurn && canAct(u.uid)} primary={primary === `ship:${u.uid}`}
                      onHover={hoverIn(u.id, u.uid)} onFocusIn={focusIn(u.id, u.uid)} onHoverOut={hoverOut}
                      onSelect={() => { setSel(u.uid); setKind(null); setGoo(null); if (u.side === 'A' && canAct(u.uid)) wantFocus.current = true; }}
                      target={reach.targets.includes(u.uid) ? acts.find((a) => a.t === 'fire' && a.target === u.uid && a.uid === sel && allowed(a)) : undefined} onFire={onPlayer} />
                  ))}
                  {game.salvos.filter((v) => v.band === b).map((v) => (
                    <span key={v.id} className={`tct-salvo ${v.side === 'A' ? 'own' : 'enemy'}`} data-feel={`salvo:${v.id}`} data-sway="" style={{ '--sway': `${swayDelay(v.id)}s` } as React.CSSProperties}>
                      <span className="tct-vis"><TorpedoToken side={v.side === 'A' ? 'own' : 'enemy'} count={v.count} /></span>
                    </span>
                  ))}
                </div>
              </section>
            );
          })}
          {banner && <TurnBanner side={banner.side} turn={banner.turn} />}
        </div>

        <aside className="tct-rail" aria-label="Orders">
          {selUnit && !game.winner && (
            <section className="tct-orders" aria-label={`${game.defs[selUnit.id].name} orders`}>
              <h3>{game.defs[selUnit.id].name} <small>{selUnit.side === 'A' ? 'yours' : 'enemy'}, {selUnit.hp}/{game.defs[selUnit.id].hp} health</small></h3>
              {selUnit.side === 'A' && unitActs.length === 0 && <p className="tct-hint">{selUnit.playedTurn === game.turn ? 'Arrived this turn: acts next turn.' : selUnit.active ? 'Done for this turn.' : yourTurn ? 'Not enough resources.' : 'Wait for your turn.'}</p>}
              {unitActs.length > 0 && <div className="tct-row wrap">
                {unitActs.map((a, i) => {
                  const isCue = !!cur?.you && sameAction(a, cur.you) && a.t !== 'fire';
                  return <button key={JSON.stringify(a)} className={`tct-btn ${i === 0 ? 'primary' : ''} ${isCue ? 'cue' : ''}`} data-primary={primary === 'act' && (cur?.you ? sameAction(a, cur.you) : i === 0) ? '' : undefined} onClick={() => onPlayer(a)}>{actionLabel(game, a)}</button>;
                })}
              </div>}
              {kind && allUnitActs.length > unitActs.length && <button className="tct-btn ghost" onClick={() => setKind(null)}>All orders</button>}
              {!scripted && <button className="tct-btn ghost tct-close" onClick={() => { setSel(null); setKind(null); }} aria-label="Close orders">×</button>}
            </section>
          )}
          <button className={`tct-endturn ${endGlow ? 'glow' : ''} ${cue === 'end' ? 'cue' : ''}`} data-primary={primary === 'end' ? '' : undefined}
            disabled={!yourTurn || busy || (scripted && cur?.you?.t !== 'end')} onClick={() => onPlayer({ t: 'end' })}>
            {yourTurn ? 'End turn' : game.winner ? 'Battle over' : `${who.Name}'s turn`}
          </button>
        </aside>
      </div>

      <footer className="tct-bottom" inert={modal}>
        <div className="tct-me">
          <PlayerBadge size={table.compact ? 36 : 52} />
          <div className="tct-crystals" role="img" aria-label={`Resources: ${yourTurn ? game.resources : 0} of ${yourTurn ? total : 0}`}>
            <b>{yourTurn ? game.resources : '-'}<small>{yourTurn ? ` of ${total} left` : ''}</small></b>
            <span className="tct-gems" aria-hidden="true">{Array.from({ length: yourTurn ? total : 0 }, (_, i) => <i key={i} className={i < game.resources ? 'on' : ''} />)}</span>
          </div>
        </div>
        <section className="tct-hand" aria-label="Your hand" style={{ '--tct-overlap': `${hand.overlap}px` } as React.CSSProperties}>
          {game.hand.A.length === 0 && <p className="tct-hint">Your whole fleet is at sea.</p>}
          {game.hand.A.map((id, i) => {
            const a = cardPlay(id);
            const ok = !!a && allowed(a) && yourTurn;
            const c = handCurve(i, game.hand.A.length);
            const d = game.defs[id], sp = game.specials?.[id];
            return (
              <button key={handKey[i]} className={`tct-card ${cue === `card:${id}` ? 'cue' : ''}`} aria-disabled={!ok}
                ref={cue === `card:${id}` ? revealInHand : undefined}
                onClick={() => { if (coarse()) { setInspect({ id, play: ok ? a : undefined }); return; } if (ok && a) onPlayer(a); }}
                onPointerEnter={hoverIn(id)} onPointerLeave={hoverOut}
                data-feel={`card:${id}`} data-drag={ok ? '' : undefined} data-rot={c.rot} data-y={c.y} data-playable={ok ? '' : undefined}
                data-primary={primary === `card:${id}` ? '' : undefined}
                aria-label={`${ok ? 'Play' : 'Card'} ${sp ? `${sp.name}, special card, cost ${sp.cost}: ${sp.text}` : `${d.name}, cost ${d.cost}, health ${d.hp}, speed ${d.spd}`}${ok ? '' : ', not playable now'}`}>
                <span className="tct-vis"><span className="tct-face">
                  <span className="tct-foil" aria-hidden="true" />
                  {sp ? <img src={img(id)} alt="" width={63} height={88} draggable={false} /> : <Art d={d} />}
                  <span className="tct-cost" aria-hidden="true">{sp ? sp.cost : d.cost}</span>
                  {/* Phone hand tile (play.css shows it only on [data-compact]): the name and stats in real text. */}
                  <span className="tct-tile" aria-hidden="true">{sp ? <><b>{sp.name}</b><small><span>Special</span></small></> : <><b>{d.name}</b><small><span>HP {d.hp}</span><span>SPD {d.spd}</span></small></>}</span>
                </span></span>
              </button>
            );
          })}
        </section>
      </footer>

      {goo && allUnitActs.length > 0 && root.current && <GooMenu acts={allUnitActs} anchor={anchorOf(root.current, goo)}
        onPick={(k) => { setGoo(null); pickKind(k); }}
        onClose={() => { const uid = goo; setGoo(null); root.current?.querySelector<HTMLElement>(`[data-feel="ship:${uid}"]`)?.focus({ preventScroll: true }); }} />}
      {inspect && <InspectView s={game} who={who} i={inspect} onPlay={inspect.play ? () => { const a = inspect.play!; setInspect(null); onPlayer(a); } : undefined} onClose={() => setInspect(null)} />}
      {game.winner && endShown && (celebrate && celebrate < 3 ? (
        <section className="tct-overlay tct-win won" aria-labelledby="tct-cel-h">
          <span className="tct-flags" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties} />)}</span>
          <h2 id="tct-cel-h">Mission {celebrate} complete</h2>
          <p>{lines[mission(celebrate).done]?.text}</p>
          <p className="tct-hint">Next: {mission((celebrate + 1) as MissionId).title}.</p>
          <div className="tct-row wrap">
            <button className="tct-btn primary" data-primary onClick={() => startMission((celebrate + 1) as MissionId)}>Next mission</button>
            <button className="tct-btn ghost" onClick={() => leave('setup')}>Skip to a free battle</button>
          </div>
        </section>
      ) : (
        <EndPanel who={who} won={game.winner.side === 'A'} how={game.winner.how} sum={summary(game, kills)} ksUrl={ksUrl}
          names={(uid) => { const u = game.units.find((x) => x.uid === uid); return u ? game.defs[u.id].name : uid; }} kills={kills.kills}
          context={{ side: game.fac.A, won: game.winner.side === 'A', turns: Math.ceil(game.turn / 2), tutorial: tutorialDone() || celebrate === 3 }}
          title={celebrate === 3 ? 'Tutorial complete' : undefined} onRematch={() => leave('setup')} onTutorial={() => startMission(1)} />
      ))}
      <div className="tct-fx" ref={fxLayer} aria-hidden="true" />
    </div>
  );
}

// Where the cue (glow) goes for a scripted step: the card to play, the ship to activate or shoot, the band to move to.
function cueOf(a: Action): string {
  switch (a.t) {
    case 'play': return `card:${a.id}`;
    case 'activate': return `ship:${a.uid}`;
    case 'fire': return `ship:${a.target}`;
    case 'move': return `band:${a.to}`;
    case 'end': return 'end';
    default: return 'act';
  }
}

function UnitToken({ s, u, selected, ready, primary, flag, cue, onSelect, onHover, onFocusIn, onHoverOut, target, onFire, kills, canMenu, open, onMenuOpen, onMenuClose }: {
  s: State; u: Unit; selected: boolean; ready: boolean; primary: boolean; flag: boolean; cue: boolean; onSelect: () => void;
  onHover: (e: React.PointerEvent) => void; onFocusIn: (e: React.FocusEvent) => void; onHoverOut: () => void; target?: Action; onFire: (a: Action) => void;
  kills: number; canMenu: boolean; open: boolean; onMenuOpen: () => void; onMenuClose: () => void;
}) {
  const d = s.defs[u.id];
  const own = u.side === 'A';
  const status = u.playedTurn === s.turn ? 'new' : u.active ? 'active' : ready ? 'ready' : '';
  return (
    <div className={`tct-unit ${own ? 'own' : 'enemy'} ${selected ? 'sel' : ''} ${target ? 'tgt' : ''} ${cue ? 'cue' : ''}`}>
      <button className="tct-unit-btn" onClick={target ? () => onFire(target) : canMenu ? (open ? onMenuClose : onMenuOpen) : onSelect} aria-pressed={selected} data-primary={primary ? '' : undefined}
        aria-haspopup={canMenu ? 'menu' : undefined} aria-expanded={canMenu ? open : undefined}
        onPointerEnter={onHover} onPointerLeave={onHoverOut} onFocus={onFocusIn} onBlur={onHoverOut} data-inspect={`${u.id}|${u.uid}`}
        data-feel={`ship:${u.uid}`} data-sway="" style={{ '--sway': `${swayDelay(u.uid)}s` } as React.CSSProperties} data-foil={flag ? '' : undefined} data-drag={ready ? '' : undefined}
        aria-label={`${d.name}, ${own ? 'yours' : 'enemy'}, health ${u.hp} of ${d.hp}${flag ? ', flagship' : ''}${u.active ? ', active' : ''}${ready ? ', ready to act' : ''}${kills ? `, sank ${kills}` : ''}${target ? ', in range, press to fire' : ''}${canMenu ? ', press for orders' : ''}`}>
        <span className="tct-vis"><span className="tct-face">
          <span className="tct-foil" aria-hidden="true" />
          <Art d={d} />
          <span className="tct-name" aria-hidden="true">{d.name}</span>
          {status && <span className={`tct-status-chip ${status}`} aria-hidden="true">{status}</span>}
          <span className="tct-hpgem" aria-hidden="true">{u.hp}</span>
          {kills > 0 && <span className="tct-kills" aria-hidden="true" title={`Sank ${kills}`}>{Array.from({ length: Math.min(kills, 5) }, (_, i) => <i key={i} />)}</span>}
        </span></span>
        {/* Table card size (2026-12-04): real-text stats, the printed ones are unreadable at board size. */}
        <span className="tct-ustats" aria-hidden="true">
          <span className="tct-ubar"><i style={{ width: `${Math.max(0, (100 * u.hp) / d.hp)}%` }} /><b>{u.hp}/{d.hp}</b></span>
          {unitStats(d).map(([k, v]) => <span key={k} className="tct-ustat" data-k={k}><small data-s={k[0]}>{k}</small>{v}</span>)}
        </span>
      </button>

      {target && <button className="tct-btn fire" onClick={() => onFire(target)} aria-label={`Fire ${target.t === 'fire' && target.weapon === 'sec' ? 'secondary' : 'main battery'} at ${d.name}`}><span aria-hidden="true">⌖</span> Fire</button>}
    </div>
  );
}

// Full-size card: on hover (desktop, no buttons, does not take focus) or on tap / long-press (phone, with Play).
function InspectView({ s, who, i, onPlay, onClose }: { s: State; who: Who; i: NonNullable<Inspect>; onPlay?: () => void; onClose: () => void }) {
  const sp = s.specials?.[i.id];
  const d = sp ? { name: sp.name, cost: sp.cost, art: true } as const : s.defs[i.id];
  const u = i.uid ? s.units.find((x) => x.uid === i.uid) : undefined;
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!i.hover) ref.current?.focus({ preventScroll: true }); }, [i.hover]);
  const owner = u ? (u.side === 'A' ? 'Yours' : who.Name) : 'In your hand';
  const body = (
    <div className="tct-inspect-card">
      {d.art ? <img src={bigImg(i.id)} alt={`${d.name} card`} width={480} height={670} /> : <SheetCard d={d} />}
      {sp ? <p className="tct-inspect-stats">{owner} · special card · cost {sp.cost} · {sp.text}</p>
        : <p className="tct-inspect-stats">{owner}{u ? ` · health ${u.hp}/${d.hp}` : ` · cost ${d.cost} · health ${d.hp}`} · speed {d.spd}</p>}
    </div>
  );
  if (i.hover) return <div className={`tct-inspect hover ${i.side ?? 'right'}`} aria-hidden="true">{body}</div>;
  return (
    <div className="tct-inspect" role="dialog" aria-modal="true" aria-label={`${d.name} card`} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {body}
      <div className="tct-row">
        {onPlay && <button className="tct-btn primary" ref={ref} onClick={onPlay}>Play {d.name} (cost {d.cost})</button>}
        <button className="tct-btn" ref={onPlay ? undefined : ref} onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

function Menu({ who, mode, focus, level, setLevel, onTutorial, onSetup, onBack, onFree, fleets }: {
  who: Who; mode: 'menu' | 'setup'; focus: boolean; level: Level; setLevel: (l: Level) => void; onTutorial: () => void; onSetup: () => void; onBack: () => void; onFree: (f: FleetId, first: 'A' | 'B' | 'random') => void;
  fleets: Fleet[];
}) {
  const [fac, setFac] = useState<FleetId>('starter-allied');
  const [first, setFirst] = useState<'A' | 'B' | 'random'>('random');
  const box = useRef<HTMLDivElement & HTMLFormElement>(null);
  useEffect(() => {
    if (!focus) return;
    box.current?.querySelector<HTMLElement>('input:checked, button')?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: 'nearest' });
  }, [mode, focus]);
  if (mode !== 'setup') {
    return (
      <div className="tct tct-menu" ref={box}>
        <div className="tct-row wrap">
          <button className="tct-btn primary big" onClick={onTutorial}>Learn to play <small>3 short missions</small></button>
          <button className="tct-btn big" onClick={onSetup}>Free battle {who.vs}</button>
        </div>
        <p className="tct-hint">Free battle decks: Allied 16 cards (2 Iowa, 2 Warspite, 5 Belfast, 7 Fletcher) against Axis 17 cards (1 Bismarck, 2 Yamato, 5 Prinz Eugen, 9 Yukikaze), shuffled. Or play the designer's full United States deck against Japan: 60 ship cards each plus the special cards whose rules are settled (Liberty Ship, Victory Ship, Blockade Runner: extra resources this turn). Provisional rules for the new sheets.</p>
      </div>
    );
  }
  return (
    <form className="tct tct-menu" ref={box} onSubmit={(e) => { e.preventDefault(); onFree(fac, first); }} onKeyDown={(e) => { if (e.key === 'Escape') onBack(); }}>
      <fieldset><legend>Your fleet</legend>
        {fleets.map((f) => <label key={f.id}><input type="radio" name="fac" checked={fac === f.id} onChange={() => setFac(f.id)} /> {f.label} <small>({f.cards.length} cards, vs {fleets.find((x) => x.id === f.vs)!.label})</small></label>)}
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

function LeaveConfirm({ onLeave, onStay }: { onLeave: () => void; onStay: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <div className="tct-leave" role="alertdialog" aria-labelledby="tct-leave-t">
      <p id="tct-leave-t">Leave this battle? It will not be saved.</p>
      <div className="tct-row">
        <button className="tct-btn" onClick={onLeave}>Leave</button>
        <button className="tct-btn primary" ref={ref} onClick={onStay}>Keep playing</button>
      </div>
    </div>
  );
}

function gooKind(a: Action): GooKind | null {
  return a.t === 'activate' || a.t === 'move' || a.t === 'fire' || a.t === 'torp' ? a.t : null;
}
// Centre of a ship's card, relative to the table root (the menu is drawn there so a band never clips it).
function anchorOf(root: HTMLElement, uid: string): { x: number; y: number } {
  // The card face, not the whole button: the button also holds the stat strip beside the card.
  const el = root.querySelector<HTMLElement>(`[data-feel="ship:${uid}"] .tct-face`) ?? root.querySelector<HTMLElement>(`[data-feel="ship:${uid}"]`);
  const r = el?.getBoundingClientRect(), o = root.getBoundingClientRect();
  return r ? { x: r.left + r.width / 2 - o.left, y: r.top + r.height / 2 - o.top } : { x: o.width / 2, y: o.height / 2 };
}
// Phone hand is a scroll row: a cued card scrolled out of view slides back in (no page scroll, the table is locked).
function revealInHand(el: HTMLElement | null) {
  const row = el?.parentElement;
  if (!el || !row || row.scrollWidth <= row.clientWidth) return;
  const l = el.offsetLeft;
  if (l < row.scrollLeft || l + el.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = Math.max(0, l - 8);
}

function tutorialDone(): boolean {
  try { return localStorage.getItem(TUT_DONE_KEY) === '1'; } catch { return false; }
}

// A torpedo salvo in the water: 1 to 3 fish (then "x4" and up) with a wake flowing past, pointing at the target side.
function TorpedoToken({ side, count }: { side: 'own' | 'enemy'; count: number }) {
  const who = side === 'own' ? 'Your' : 'Enemy';
  const label = `${who} torpedoes, ${count}, closing`;
  return (
    <span className="tct-face tct-torp" role="img" aria-label={label} title={`${count} ${side === 'own' ? 'of your' : 'enemy'} torpedo${count > 1 ? 'es' : ''}. Hits next turn unless the target evades.`}>
      {Array.from({ length: Math.min(3, count) }, (_, i) => (
        <svg key={i} className="tct-fish" viewBox="0 0 22 8" width="22" height="8" aria-hidden="true"><path d="M1 4h15l4-2.5v5L16 4M2.5 2h13a2 2 0 0 1 0 4h-13a1.5 1.5 0 0 1 0-4z" fill="currentColor" stroke="currentColor" strokeWidth=".6" strokeLinejoin="round" /></svg>
      ))}
      {count > 3 && <b className="tct-torp-n" aria-hidden="true">x{count}</b>}
    </span>
  );
}

// Fallback face for a card with no render yet (every printed and sheet ship has one; a test checks the sheet ships).
const KIND = { BB: 'Battleship', CA: 'Cruiser', DD: 'Destroyer' } as const;
function Art({ d }: { d: ShipDef }) {
  if (d.art) return <img src={img(d.id)} alt="" width={63} height={88} draggable={false} />;
  return <span className={`tct-noart ${d.fac === 'Allied' ? 'al' : 'ax'}`} aria-hidden="true"><b>{d.name}</b><small>{KIND[d.kind]}</small></span>;
}
const gun = (b: ShipDef['main']) => (b ? `${b.guns} x ${b.calibre}" (${b.pen}), reach ${b.reach}` : '-');
function SheetCard({ d }: { d: ShipDef }) {
  const torps = d.mounts.map((m) => `${m.tubes}${m.side}${m.reload ? ` (reload ${m.reload})` : ''}`).join(', ');
  return (
    <dl className="tct-sheetcard" aria-label={`${d.name} card`}>
      <dt className="tct-sheetcard-name">{d.name}</dt><dd>{KIND[d.kind]}, {d.fac}</dd>
      <dt>Cost</dt><dd>{d.cost}</dd><dt>Health</dt><dd>{d.hp}</dd><dt>Speed</dt><dd>{d.spd}</dd><dt>Armour</dt><dd>{d.arm}</dd>
      <dt>Main</dt><dd>{gun(d.main)}</dd><dt>Secondary</dt><dd>{gun(d.sec)}</dd><dt>Torpedoes</dt><dd>{torps || '-'}</dd>
      {d.abilities.length > 0 && <><dt>Special</dt><dd>{d.abilities.map((a) => a.kind.replace(/-/g, ' ')).join(', ')}</dd></>}
    </dl>
  );
}
