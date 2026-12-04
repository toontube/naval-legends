// Game feel for the play screen: the DOM side of src/lib/tct/feel.ts. React renders the logical layout (slots);
// this file moves a visual layer inside each slot toward it (springs), sways ships at sea, tilts the hovered card,
// runs drag to act, and plays combat beats from engine events in an overlay. Transform and opacity only (plus the
// foil's gradient position). Input is never blocked: state changes at once, visuals queue behind it and can be
// skipped. The idle sway and the foil drift are CSS animations (compositor, no JS per frame); the frame loop here
// only runs while something glides, tilts or is dragged, and stops when the board is off-screen or the tab is hidden. Reduced motion: no sway, tilt, shake or
// travel; results show at once with short crossfades.
import type { Band, GameEvent, Side } from '../../lib/tct/engine';
import { dieTumble, fxBeats, leanFromVelocity, settled, shakeAmp, stepSpring, BIG_HIT, type Beat, type Drag, type Spring } from '../../lib/tct/feel';

type Rect = { x: number; y: number; w: number; h: number };
/** A moment the Dispatch strip and the turn banner hang off: a combat beat, or a change of turn. */
export type Cue = Beat | { kind: 'turn'; side: Side };
export const TURN_BANNER_MS = 900;
type Item = {
  key: string; slot: HTMLElement; vis: HTMLElement; rect: Rect; ox: Spring; oy: Spring;
  rx: number; ry: number; tx: number; ty: number; base: { rot: number; y: number };
  foil: HTMLElement | null; drag?: { sx: number; sy: number; scale: number }; last: string; lastFoil: string;
};
// targets/fire: aim mode. A ship that can fire right now does not travel when dragged: a curved brass arrow runs from it
// to the pointer, and releasing on an enemy in range fires (releasing on a lit band still moves).
export type FeelHooks = { bands: (d: Drag) => Band[]; drop: (d: Drag, b: Band) => boolean; highlight: (b: Band[] | null) => void;
  targets?: (d: Drag) => string[]; fire?: (d: Drag, uid: string) => boolean };
type Pending = { id: number; slot: HTMLElement; key: string; drag: Drag; x0: number; y0: number; lx: number; lt: number; touch: boolean; armed: boolean; bands: Band[]; targets: string[]; aim: boolean; timer: number };

const LONG_PRESS = 220; // ms a finger rests on a card before it lifts (a quicker swipe scrolls the page)
const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const toDrag = (key: string): Drag | null => {
  const [k, v] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  return k === 'card' ? { kind: 'card', id: v } : k === 'ship' ? { kind: 'ship', uid: v } : null;
};
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class Feel {
  private items = new Map<string, Item>();
  private hints = new Map<string, Rect>();
  private raf = 0;
  private lastT = 0;
  private visible = true;
  private io?: IntersectionObserver;
  private rm = matchMedia('(prefers-reduced-motion: reduce)');
  private fine = matchMedia('(hover: hover) and (pointer: fine)');
  private pend: Pending | null = null;
  private swallow = false;
  private hovered: Item | null = null;
  private queue: Promise<void> = Promise.resolve();
  private queued = 0;
  private ff = false; // fast-forward the queued beats (the player clicked)
  private running = new Set<Animation>();
  private syncWaiters: (() => void)[] = [];
  fast = false;
  /** Called as each cue starts and at its impact (a turn's impact is when its banner has gone). */
  onBeat: ((cue: Cue, phase: 'start' | 'impact') => void) | null = null;
  onSkip: (() => void) | null = null;
  private fireImpact: (() => void) | null = null;
  private holds = new Set<() => void>();
  /** A pause in the queue that skip() ends at once. */
  private hold(ms: number) {
    if (this.ff) return Promise.resolve();
    return new Promise<void>((res) => {
      const done = () => { clearTimeout(t); this.holds.delete(done); res(); };
      const t = setTimeout(done, ms);
      this.holds.add(done);
    });
  }

  constructor(readonly root: HTMLElement, private layer: HTMLElement, private hooks: FeelHooks) {
    const on = <K extends keyof HTMLElementEventMap>(t: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => {
      root.addEventListener(t, f as EventListener, o);
      this.off.push(() => root.removeEventListener(t, f as EventListener, o));
    };
    on('pointerdown', (e) => this.down(e));
    on('pointermove', (e) => { this.move(e); this.hover(e); });
    on('pointerup', (e) => this.up(e, true));
    on('pointercancel', (e) => this.up(e, false));
    on('pointerleave', () => this.unhover());
    on('touchmove', (e) => { if (this.pend?.armed) e.preventDefault(); }, { passive: false });
    on('contextmenu', (e) => { if (this.pend) e.preventDefault(); });
    on('click', (e) => { if (this.swallow) { this.swallow = false; e.stopPropagation(); e.preventDefault(); } }, { capture: true });
    // Any press while beats are playing speeds the rest up (the press itself still does what it does).
    on('pointerdown', () => { if (this.queued) this.skip(); }, { capture: true });
    on('keydown', () => { if (this.queued) this.skip(); }, { capture: true });
    const vis = () => this.pause();
    document.addEventListener('visibilitychange', vis);
    this.off.push(() => document.removeEventListener('visibilitychange', vis));
    if ('IntersectionObserver' in window) {
      this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.pause(); });
      this.io.observe(root);
    }
  }
  private off: (() => void)[] = [];
  private get reduced() { return this.rm.matches; }
  private get live() { return this.visible && !document.hidden; }

  destroy() {
    this.off.forEach((f) => f());
    this.io?.disconnect();
    cancelAnimationFrame(this.raf);
    this.running.forEach((a) => a.cancel());
  }
  private pause() {
    if (this.live) { delete this.root.dataset.paused; this.kick(); } else this.root.dataset.paused = '';
  }

  // --- Slots: called after every React commit ---
  private rel(el: Element): Rect {
    const o = this.root.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
  }
  private visual(it: Item): Rect { return { ...it.rect, x: it.rect.x + it.ox.x, y: it.rect.y + it.oy.x + it.base.y }; }
  sync() {
    const seen = new Set<string>();
    for (const slot of this.root.querySelectorAll<HTMLElement>('[data-feel]')) {
      const key = slot.dataset.feel!;
      const vis = slot.querySelector<HTMLElement>('.tct-vis');
      if (!vis) continue;
      seen.add(key);
      const rect = this.rel(slot);
      let it = this.items.get(key);
      if (!it) {
        it = { key, slot, vis, rect, ox: { x: 0, v: 0 }, oy: { x: 0, v: 0 }, rx: 0, ry: 0, tx: 0, ty: 0, base: { rot: 0, y: 0 }, foil: null, last: '', lastFoil: '' };
        const from = this.hints.get(key);
        this.hints.delete(key);
        if (from) { const a = center(from), b = center(rect); it.ox.x = a.x - b.x; it.oy.x = a.y - b.y; }
        this.items.set(key, it);
      } else {
        // The slot moved (a ship changed band, the hand reflowed): keep the visual where it was and let it glide.
        const a = center(it.rect), b = center(rect);
        it.ox.x += a.x - b.x; it.oy.x += a.y - b.y;
        if (it.drag) { it.drag.sx += a.x - b.x; it.drag.sy += a.y - b.y; }
        if (it.vis !== vis) it.last = '';
      }
      Object.assign(it, { slot, vis, rect, foil: vis.querySelector<HTMLElement>('.tct-foil'),
        base: { rot: Number(slot.dataset.rot ?? 0), y: Number(slot.dataset.y ?? 0) } });
      if (this.reduced && !it.drag) { it.ox = { x: 0, v: 0 }; it.oy = { x: 0, v: 0 }; }
    }
    for (const k of [...this.items.keys()]) if (!seen.has(k)) this.items.delete(k);
    this.syncWaiters.splice(0).forEach((f) => f());
    this.kick();
  }
  private nextSync() { return Promise.race([new Promise<void>((r) => this.syncWaiters.push(r)), wait(150)]); }

  // --- The frame loop: one transform per visual layer ---
  private kick() { if (!this.raf && this.live) { this.lastT = performance.now(); this.raf = requestAnimationFrame((t) => this.frame(t)); } }
  private frame(t: number) {
    this.raf = 0;
    const dt = Math.max(0, (t - this.lastT) / 1000);
    this.lastT = t;
    const calm = this.reduced;
    let busy = false;
    for (const it of this.items.values()) {
      if (!it.drag) {
        stepSpring(it.ox, 0, dt); stepSpring(it.oy, 0, dt);
        if (!settled(it.ox, 0) || !settled(it.oy, 0)) busy = true;
        else { it.ox = { x: 0, v: 0 }; it.oy = { x: 0, v: 0 }; }
      } else busy = true;
      it.rx += (it.tx - it.rx) * Math.min(1, dt * 12);
      it.ry += (it.ty - it.ry) * Math.min(1, dt * 12);
      if (Math.abs(it.rx - it.tx) > 0.05 || Math.abs(it.ry - it.ty) > 0.05) busy = true;
      const lean = calm ? 0 : leanFromVelocity(it.ox.v);
      const tilt = calm ? '' : ` rotateX(${it.rx.toFixed(2)}deg) rotateY(${it.ry.toFixed(2)}deg)`;
      const scale = it.drag ? ` scale(${it.drag.scale})` : '';
      const tf = `perspective(700px) translate3d(${it.ox.x.toFixed(1)}px,${(it.oy.x + it.base.y).toFixed(1)}px,0) rotate(${(it.base.rot + lean).toFixed(2)}deg)${tilt}${scale}`;
      if (tf !== it.last) { it.vis.style.transform = tf; it.last = tf; }
      if (it.foil) {
        // The foil sheen slides with the tilt (it drifts on its own in CSS at rest).
        const f = calm ? '' : `${(it.ry * 2.5).toFixed(1)}% ${(-it.rx * 2.5).toFixed(1)}%`;
        if (f !== it.lastFoil) { it.foil.style.translate = f; it.lastFoil = f; }
      }
    }
    if (busy) this.kick();
  }

  // --- Hover tilt toward the cursor (mouse only) ---
  private hover(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || !this.fine.matches || this.reduced || this.pend?.armed) return;
    const slot = (e.target as Element).closest<HTMLElement>('[data-feel]');
    const it = slot ? this.items.get(slot.dataset.feel!) : undefined;
    if (it !== this.hovered) this.unhover();
    if (!it) return;
    this.hovered = it;
    const r = slot!.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    it.tx = (0.5 - py) * 12; it.ty = (px - 0.5) * 12;
    this.kick();
  }
  private unhover() { if (this.hovered) { this.hovered.tx = 0; this.hovered.ty = 0; this.hovered = null; this.kick(); } }

  // --- Drag to act ---
  private down(e: PointerEvent) {
    if (this.pend || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const slot = (e.target as Element).closest<HTMLElement>('[data-drag]');
    const drag = slot && toDrag(slot.dataset.feel ?? '');
    if (!slot || !drag) return;
    const touch = e.pointerType === 'touch';
    this.pend = { id: e.pointerId, slot, key: slot.dataset.feel!, drag, x0: e.clientX, y0: e.clientY, lx: e.clientX, lt: e.timeStamp, touch, armed: false, bands: [], targets: [], aim: false, timer: 0 };
    if (touch) this.pend.timer = window.setTimeout(() => this.arm(), LONG_PRESS);
  }
  private arm() {
    const p = this.pend;
    const it = p && this.items.get(p.key);
    if (!p || !it) return;
    p.bands = this.hooks.bands(p.drag);
    p.targets = p.drag.kind === 'ship' ? this.hooks.targets?.(p.drag) ?? [] : [];
    if (!p.bands.length && !p.targets.length) { this.cancel(); return; }
    p.armed = true;
    p.aim = p.targets.length > 0;
    it.drag = { sx: it.ox.x, sy: it.oy.x, scale: this.reduced ? 1.04 : p.aim ? 1.06 : 1.12 };
    for (const t of p.targets) this.slotOf(`ship:${t}`)?.setAttribute('data-aim', '');
    p.slot.dataset.dragging = '';
    this.root.dataset.dragging = '';
    try { p.slot.setPointerCapture(p.id); } catch { /* pointer already gone */ }
    this.hooks.highlight(p.bands);
    this.unhover();
    this.kick();
  }
  private move(e: PointerEvent) {
    const p = this.pend;
    if (!p || e.pointerId !== p.id) return;
    const dx = e.clientX - p.x0, dy = e.clientY - p.y0;
    if (!p.armed) {
      if (Math.hypot(dx, dy) > (p.touch ? 8 : 5)) { if (p.touch) this.cancel(); else this.arm(); }
      if (!this.pend?.armed) return;
    }
    const it = this.items.get(p.key);
    if (!it?.drag) return;
    const dt = Math.max(1, e.timeStamp - p.lt) / 1000;
    it.ox.v = it.ox.v * 0.6 + ((e.clientX - p.lx) / dt) * 0.4; // lean toward the direction of travel
    p.lx = e.clientX; p.lt = e.timeStamp;
    const tgt = p.aim ? this.targetAt(p, e.clientX, e.clientY) : null;
    if (p.aim) this.drawArrow(p, e.clientX, e.clientY, tgt);
    else { it.ox.x = it.drag.sx + dx; it.oy.x = it.drag.sy + dy; }
    for (const t of p.targets) { const el = this.slotOf(`ship:${t}`); if (el) { if (t === tgt) el.dataset.over = ''; else delete el.dataset.over; } }
    const over = tgt ? null : this.bandAt(e.clientX, e.clientY);
    for (const b of this.root.querySelectorAll<HTMLElement>('.tct-band[data-band]')) {
      if (over !== null && Number(b.dataset.band) === over && p.bands.includes(over)) b.dataset.over = ''; else delete b.dataset.over;
    }
    this.kick();
  }
  private up(e: PointerEvent, drop: boolean) {
    const p = this.pend;
    if (!p || e.pointerId !== p.id) return;
    if (!p.armed) { this.cancel(); return; }
    const it = this.items.get(p.key);
    const tgt = drop && p.aim ? this.targetAt(p, e.clientX, e.clientY) : null;
    const band = drop && !tgt ? this.bandAt(e.clientX, e.clientY) : null;
    this.cancel();
    this.swallow = true; // the click that follows this release is not a tap
    setTimeout(() => { this.swallow = false; }, 400);
    if (it) {
      it.drag = undefined;
      it.ox.v = 0;
      const ok = tgt ? !!this.hooks.fire?.(p.drag, tgt) : band !== null && p.bands.includes(band) && this.hooks.drop(p.drag, band);
      if (!ok && this.reduced) { it.ox = { x: 0, v: 0 }; it.oy = { x: 0, v: 0 }; } // no travel: straight home
    }
    this.kick();
  }
  private cancel() {
    const p = this.pend;
    if (!p) return;
    clearTimeout(p.timer);
    this.pend = null;
    if (!p.armed) return;
    delete p.slot.dataset.dragging;
    delete this.root.dataset.dragging;
    this.root.querySelectorAll<HTMLElement>('[data-over]').forEach((b) => delete b.dataset.over);
    this.root.querySelectorAll<HTMLElement>('[data-aim]').forEach((b) => b.removeAttribute('data-aim'));
    this.arrow?.remove(); this.arrow = null;
    this.hooks.highlight(null);
    const it = this.items.get(p.key);
    if (it) it.drag = undefined;
  }
  private arrow: SVGSVGElement | null = null;
  private slotOf(key: string) { return this.root.querySelector<HTMLElement>(`[data-feel="${CSS.escape(key)}"]`); }
  private targetAt(p: Pending, x: number, y: number): string | null {
    for (const t of p.targets) {
      const r = this.slotOf(`ship:${t}`)?.getBoundingClientRect();
      if (r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return t;
    }
    return null;
  }
  // The targeting arrow: a quadratic curve bowing away from the straight line, with a head, snapped to the target.
  private drawArrow(p: Pending, x: number, y: number, tgt: string | null) {
    const o = this.root.getBoundingClientRect();
    // Card face to card face (a ship's button also holds the stat strip beside its card).
    const face = (el: HTMLElement | null | undefined) => (el?.querySelector<HTMLElement>('.tct-face') ?? el)?.getBoundingClientRect();
    const a = face(p.slot)!;
    const t = tgt ? face(this.slotOf(`ship:${tgt}`)) : undefined;
    const x0 = a.left + a.width / 2 - o.left, y0 = a.top + a.height / 2 - o.top;
    const x1 = (t ? t.left + t.width / 2 : x) - o.left, y1 = (t ? t.top + t.height / 2 : y) - o.top;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const bow = this.reduced ? 0 : Math.min(80, len * 0.25);
    const cx = mx + (-(y1 - y0) / len) * bow, cy = my + ((x1 - x0) / len) * bow;
    const ang = Math.atan2(y1 - cy, x1 - cx);
    const head = (d: number) => `${(x1 - 16 * Math.cos(ang + d)).toFixed(1)},${(y1 - 16 * Math.sin(ang + d)).toFixed(1)}`;
    if (!this.arrow) {
      const ns = 'http://www.w3.org/2000/svg';
      this.arrow = document.createElementNS(ns, 'svg');
      this.arrow.setAttribute('class', 'tct-arrow');
      this.arrow.innerHTML = '<path class="tct-arrow-line"/><polygon class="tct-arrow-head"/>';
      this.layer.appendChild(this.arrow);
    }
    this.arrow.dataset.lock = tgt ? '1' : '';
    this.arrow.querySelector('path')!.setAttribute('d', `M${x0.toFixed(1)} ${y0.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`);
    this.arrow.querySelector('polygon')!.setAttribute('points', `${x1.toFixed(1)},${y1.toFixed(1)} ${head(0.45)} ${head(-0.45)}`);
  }
  private bandAt(x: number, y: number): Band | null {
    for (const b of this.root.querySelectorAll<HTMLElement>('.tct-band[data-band]')) {
      const r = b.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return Number(b.dataset.band) as Band;
    }
    return null;
  }

  // --- Combat beats ---
  /** Call with an action's events BEFORE the new state renders: snapshots where things are and clones sinking ships. */
  capture(events: GameEvent[]) {
    // A played card becomes a ship where the card was; a torpedo salvo leaves from its ship.
    for (const e of events) {
      const [from, to] = e.e === 'played' ? [`card:${e.id}`, `ship:${e.uid}`] : e.e === 'launched' ? [`ship:${e.uid}`, `salvo:${e.salvo}`] : [];
      const it = from ? this.items.get(from) : undefined;
      if (it && to) this.hints.set(to, this.visual(it));
    }
    const beats = fxBeats(events);
    const turns = events.flatMap((e) => (e.e === 'turn' ? [{ kind: 'turn' as const, side: e.side }] : []));
    if (!beats.length && !turns.length) return;
    const snap = new Map<string, Rect>();
    const ghosts = new Map<string, HTMLElement>();
    for (const [k, it] of this.items) snap.set(k, this.visual(it));
    for (const b of beats) if (b.kind === 'sink') { const it = this.items.get(`ship:${b.uid}`); if (it) ghosts.set(b.uid, it.vis.cloneNode(true) as HTMLElement); }
    this.queued++;
    this.queue = this.queue
      .then(() => this.nextSync())
      .then(async () => {
        for (const b of beats) {
          let fired = false;
          const fire = () => { if (!fired) { fired = true; this.onBeat?.(b, 'impact'); } };
          this.fireImpact = fire;
          this.onBeat?.(b, 'start');
          try { await this.beat(b, snap, ghosts); } finally { this.fireImpact = null; fire(); }
        }
        // The turn banner holds the queue (so the bot waits for it) and a click skips it like any beat.
        for (const t of turns) {
          this.onBeat?.(t, 'start');
          try { await this.hold(this.ms(TURN_BANNER_MS)); } finally { this.onBeat?.(t, 'impact'); }
        }
      })
      .catch((err) => console.error('[tct fx]', err))
      .finally(() => { if (--this.queued === 0) this.ff = false; });
  }
  /** Resolves when every queued beat has played. */
  idle() { return this.queue; }
  skip() {
    this.ff = true;
    this.holds.forEach((h) => h());
    this.onSkip?.();
    this.running.forEach((a) => { try { a.finish(); } catch { /* infinite or detached */ } });
  }
  private ms(base: number) { return this.ff ? 1 : base * (this.fast ? 0.5 : 1); }
  private at(k: string, snap: Map<string, Rect>) {
    const it = this.items.get(k);
    return it ? this.visual(it) : snap.get(k);
  }
  private el(cls: string, x: number, y: number, text = '') {
    const d = document.createElement('div');
    d.className = cls;
    d.style.left = `${x}px`; d.style.top = `${y}px`;
    if (text) d.textContent = text;
    this.layer.appendChild(d);
    return d;
  }
  private anim(el: Element, kf: Keyframe[], ms: number, easing = 'cubic-bezier(0.22, 1, 0.36, 1)', delay = 0) {
    const a = el.animate(kf, { duration: Math.max(1, ms), easing, fill: 'forwards', delay: this.ff ? 0 : delay });
    this.running.add(a);
    const done = a.finished.catch(() => undefined).then(() => { this.running.delete(a); });
    if (this.ff) a.finish();
    return done;
  }
  private gone(el: Element, after: Promise<unknown>) { after.then(() => el.remove()); }

  private async beat(b: Beat, snap: Map<string, Rect>, ghosts: Map<string, HTMLElement>) {
    if (b.kind === 'sink') return this.sink(b.uid, snap, ghosts.get(b.uid));
    const to = this.at(`ship:${b.to}`, snap);
    if (!to) return;
    const B = center(to);
    const calm = this.reduced;
    const big = b.hit && b.dmg >= BIG_HIT;
    if (b.kind === 'shot') {
      const fromR = this.at(`ship:${b.from}`, snap);
      const A = fromR ? center(fromR) : B;
      const die = b.roll === null ? null : this.die(b.roll, `needs ${b.need}+`, (A.x + B.x) / 2 + 28, (A.y + B.y) / 2);
      if (!calm && fromR) {
        const flash = this.el('tct-flash', A.x, A.y);
        this.gone(flash, this.anim(flash, [{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.5)', opacity: 0 }], this.ms(220), 'ease-out'));
        const shell = this.el('tct-shell', A.x, A.y);
        const arc = Math.min(90, Math.hypot(B.x - A.x, B.y - A.y) * 0.35);
        const kf = Array.from({ length: 9 }, (_, i) => {
          const p = i / 8;
          return { transform: `translate(${(B.x - A.x) * p - 3}px,${(B.y - A.y) * p - arc * 4 * p * (1 - p) - 3}px)`, opacity: i === 8 ? 0.6 : 1 };
        });
        const flight = this.anim(shell, kf, this.ms(420), 'linear');
        this.gone(shell, flight);
        await Promise.all([flight, die?.rolled]);
      } else await die?.rolled;
      await this.impact(b, B, to, big, b.hit ? `-${b.dmg}` : 'Miss');
      if (die) this.gone(die.box, this.anim(die.box, [{ opacity: 1 }, { opacity: 0 }], this.ms(300), 'ease-in', this.ms(500)));
      return;
    }
    // Torpedo: a dodge shows the fish passing by; a hit throws up a water column.
    const die = b.roll === null || b.need === null ? null : this.die(b.roll, `dodges on ${b.need}+`, B.x + to.w / 2 + 22, B.y);
    if (!b.hit && !calm) {
      const fish = this.el('tct-torp-pass', B.x, B.y + to.h * 0.25);
      this.gone(fish, this.anim(fish, [{ transform: 'translate(-90px,0)', opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { transform: 'translate(90px,0)', opacity: 0 }], this.ms(650), 'ease-in-out'));
    }
    await die?.rolled;
    await this.impact(b, B, to, big, b.hit ? `-${b.dmg}` : 'Dodged');
    if (die) this.gone(die.box, this.anim(die.box, [{ opacity: 1 }, { opacity: 0 }], this.ms(300), 'ease-in', this.ms(500)));
  }
  private die(face: number, label: string, x: number, y: number) {
    const box = this.el('tct-die', x, y);
    const cube = document.createElement('b');
    const cap = document.createElement('small');
    cap.textContent = label;
    box.append(cube, cap);
    if (this.reduced || this.ff) { cube.textContent = String(face); return { box, rolled: this.anim(box, [{ opacity: 0 }, { opacity: 1 }], this.ms(150), 'linear') }; }
    const faces = dieTumble(face, 6, Math.random);
    const total = this.ms(480);
    faces.forEach((f, i) => setTimeout(() => { cube.textContent = String(f); }, this.ff ? 0 : (total / faces.length) * i));
    const rolled = this.anim(cube, [{ transform: 'rotate(-540deg) scale(.6)' }, { transform: 'rotate(0) scale(1)' }], total, 'cubic-bezier(0.22, 1, 0.36, 1)')
      .then(() => { cube.textContent = String(face); });
    return { box, rolled };
  }
  private async impact(b: Exclude<Beat, { kind: 'sink' }>, B: { x: number; y: number }, to: Rect, big: boolean, text: string) {
    const calm = this.reduced;
    const kind = b.hit ? 'hit' : 'miss';
    this.fireImpact?.();
    if (!calm) {
      if (b.hit) {
        const cls = b.kind === 'torp' ? 'tct-column' : 'tct-boom';
        const fx = this.el(cls, B.x, b.kind === 'torp' ? to.y + to.h : B.y);
        this.gone(fx, b.kind === 'torp'
          ? this.anim(fx, [{ transform: 'translate(-50%,-100%) scaleY(0)', opacity: 1 }, { transform: 'translate(-50%,-100%) scaleY(1)', opacity: 1, offset: 0.4 }, { transform: 'translate(-50%,-100%) scaleY(1.1)', opacity: 0 }], this.ms(700), 'ease-out')
          : this.anim(fx, [{ transform: 'translate(-50%,-50%) scale(.2)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.6)', opacity: 0 }], this.ms(360), 'ease-out'));
      } else if (b.kind === 'shot') {
        const sp = this.el('tct-splash', B.x + (Math.random() < 0.5 ? -1 : 1) * to.w * 0.45, B.y + to.h * 0.2);
        this.gone(sp, this.anim(sp, [{ transform: 'translate(-50%,-50%) scale(.2)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.4)', opacity: 0 }], this.ms(520), 'ease-out'));
      }
      if (big) this.shake(shakeAmp(b.dmg, false));
    }
    if (big) this.foilHit(b.to);
    const pop = this.el(`tct-pop ${kind}`, B.x, B.y - to.h * 0.15, text);
    this.gone(pop, calm
      ? this.anim(pop, [{ opacity: 0, transform: 'translate(-50%,-50%)' }, { opacity: 1, transform: 'translate(-50%,-50%)', offset: 0.15 }, { opacity: 1, transform: 'translate(-50%,-50%)', offset: 0.8 }, { opacity: 0, transform: 'translate(-50%,-50%)' }], this.ms(1400), 'linear')
      : this.anim(pop, [{ opacity: 0, transform: 'translate(-50%,-30%) scale(.6)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1.15)', offset: 0.15 }, { opacity: 1, transform: 'translate(-50%,-60%) scale(1)', offset: 0.7 }, { opacity: 0, transform: 'translate(-50%,-90%) scale(1)' }], this.ms(1200), 'ease-out'));
    await wait(this.ms(calm ? 250 : 320));
  }
  private foilHit(uid: string) {
    const it = this.items.get(`ship:${uid}`);
    if (!it) return;
    it.vis.dataset.foil = 'hit';
    this.kick();
    setTimeout(() => { delete it.vis.dataset.foil; }, 2600);
  }
  private shake(amp: number) {
    const board = this.root.querySelector<HTMLElement>('.tct-board');
    if (!board || !amp || this.reduced) return;
    const k = [0, 1, -0.8, 0.55, -0.35, 0.15, 0].map((f, i) => ({ transform: `translate(${(f * amp).toFixed(1)}px,${(i % 2 ? -1 : 1) * f * amp * 0.4}px)` }));
    this.anim(board, k, this.ms(340), 'linear').then(() => board.getAnimations().forEach((a) => a.cancel()));
  }
  private async sink(uid: string, snap: Map<string, Rect>, ghost?: HTMLElement) {
    const r = snap.get(`ship:${uid}`);
    this.fireImpact?.();
    if (!r || !ghost) return;
    const sea = this.el('tct-sink', r.x, r.y);
    sea.style.width = `${r.w}px`; sea.style.height = `${r.h}px`;
    ghost.style.transform = '';
    ghost.removeAttribute('data-foil');
    sea.appendChild(ghost);
    if (this.reduced) {
      await this.anim(ghost, [{ opacity: 1 }, { opacity: 0 }], this.ms(450), 'linear');
      sea.remove();
      return;
    }
    this.shake(shakeAmp(0, true));
    for (let i = 0; i < 6; i++) {
      const bub = document.createElement('i');
      bub.className = 'tct-bubble';
      bub.style.left = `${15 + Math.random() * 70}%`;
      sea.appendChild(bub);
      this.anim(bub, [{ transform: 'translate(0,0) scale(.4)', opacity: 0 }, { opacity: 0.9, offset: 0.2 }, { transform: `translate(${(Math.random() - 0.5) * 16}px,-${r.h * 0.7}px) scale(1)`, opacity: 0 }], this.ms(900), 'ease-out', this.ms(250 + i * 90));
    }
    await this.anim(ghost, [
      { transform: 'translateY(0) rotate(0)', opacity: 1 },
      { transform: `translateY(${r.h * 0.15}px) rotate(9deg)`, opacity: 1, offset: 0.35 },
      { transform: `translateY(${r.h * 1.05}px) rotate(16deg)`, opacity: 0.15 },
    ], this.ms(1300), 'cubic-bezier(0.55, 0, 0.75, 0.45)');
    await wait(this.ms(250));
    sea.remove();
  }
}
