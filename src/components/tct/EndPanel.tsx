// End of a battle: a "Bravo Zulu" dispatch on a win, a quiet note on a loss, then two optional steps.
// Step 1 (feedback) never asks for an email. Step 2 (wishlist) follows step 1, saved or skipped (Max, 2026-12-04).
// Both post through the shared subscribe helper, so the honeypot, the time-to-submit rule and honest errors match
// every other form on the site.
import { useEffect, useRef, useState } from 'react';
import { canSendFeedback, feedbackDetails, nextEndStep, type EndStep, NO_FEEDBACK, TEXT_MAX, type Buy, type Confusing, type Feedback, type Summary } from '../../lib/tct/endgame';
import { postSubscribe } from '../../scripts/subscribe-form';
import { track } from '../../lib/tct/track';
import type { Who } from '../../lib/tct/persona';

type Ctx = { side: string; won: boolean; turns: number; tutorial: boolean };
type Props = {
  who: Who; won: boolean; how: string; sum: Summary; kills: Record<string, string[]>; names: (uid: string) => string;
  ksUrl: string | null; title?: string; context: Ctx; onRematch: () => void; onTutorial: () => void;
};

export function EndPanel({ who, won, how, sum, kills, names, ksUrl, title, context, onRematch, onTutorial }: Props) {
  const ref = useRef<HTMLButtonElement>(null);
  const [step, setStep] = useState<EndStep>('feedback');
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  const howText = how === 'hold-long'
    ? (won ? 'You held the enemy Long band' : `${who.Name} held your Long band`)
    : (won ? 'You sank the whole enemy fleet' : `${who.Name} sank your whole fleet`);
  return (
    <section className={`tct-overlay tct-win ${won ? 'won' : 'lost'}`} aria-labelledby="tct-win-h">
      {won && <span className="tct-flags" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties} />)}</span>}
      {won && <p className="tct-dispatch-tag" aria-hidden="true">Dispatch · Bravo Zulu</p>}
      <h2 id="tct-win-h">{title ?? (won ? `Bravo Zulu, Captain. You beat ${who.name}.` : `${who.Name} wins this time.`)}</h2>
      <p id="tct-win-p">{howText} after {sum.turns} turns each.{!won && ' Every captain loses a few. The sea will be there tomorrow.'}</p>
      <dl className="tct-summary">
        <div><dt>Enemy ships sunk</dt><dd>{sum.sunk}</dd></div>
        <div><dt>Ships lost</dt><dd>{sum.lost}</dd></div>
        <div><dt>Turns each</dt><dd>{sum.turns}</dd></div>
        {sum.mvp && <div><dt>MVP</dt><dd>{sum.mvp.name} <small>({sum.mvp.kills} sunk)</small></dd></div>}
      </dl>
      {sum.afloat.length > 0 && <ul className="tct-afloat" aria-label="Your ships still afloat">
        {sum.afloat.map((uid) => {
          const k = kills[uid]?.length ?? 0;
          return <li key={uid}>{names(uid)} <span className="tct-afloat-tag">still afloat</span>
            {k > 0 && <span className="tct-kills inline" role="img" aria-label={`sank ${k}`}>{Array.from({ length: Math.min(k, 5) }, (_, i) => <i key={i} />)}</span>}</li>;
        })}
      </ul>}
      <div className="tct-row wrap">
        <button className="tct-btn primary" ref={ref} aria-describedby="tct-win-h tct-win-p" onClick={onRematch}>{won ? 'Play again' : 'Rematch'}</button>
        <button className="tct-btn ghost" onClick={onTutorial}>Replay the tutorial</button>
        {ksUrl && <a className="tct-btn" href={ksUrl} onClick={() => track('tct_ks_click', { context: won ? 'win' : 'loss' })}>Follow on Kickstarter</a>}
      </div>
      {step === 'feedback' && <FeedbackStep context={context} onSent={() => setStep(nextEndStep('feedback', 'sent'))} onSkip={() => setStep(nextEndStep('feedback', 'skip'))} />}
      {step === 'wishlist' && <WishlistStep won={won} onDone={() => setStep(nextEndStep('wishlist', 'done'))} />}
    </section>
  );
}

const CONFUSING: [Confusing, string][] = [['rules', 'Rules'], ['buttons', 'Buttons'], ['next', 'What next'], ['nothing', 'Nothing']];
const BUY: [Buy, string][] = [['yes', 'Yes'], ['maybe', 'Maybe'], ['no', 'No']];

function FeedbackStep({ context, onSent, onSkip }: { context: Ctx; onSent: () => void; onSkip: () => void }) {
  const [f, setF] = useState<Feedback>(NO_FEEDBACK);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const startedAt = useRef(performance.now());
  const hp = useRef<HTMLInputElement>(null);
  const toggle = (c: Confusing) => setF((x) => {
    if (c === 'nothing') return { ...x, confusing: x.confusing.includes('nothing') ? [] : ['nothing'] };
    const rest = x.confusing.filter((v) => v !== 'nothing');
    return { ...x, confusing: rest.includes(c) ? rest.filter((v) => v !== c) : [...rest, c] };
  });
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!canSendFeedback(f) || sending) return;
    setSending(true); setErr(null);
    const r = await postSubscribe({ source: 'tct-feedback', details: feedbackDetails(f, context) }, { hp: hp.current?.value ?? '', startedAt: startedAt.current });
    setSending(false);
    if (r.ok) { track('tct_feedback', { fun: f.fun, buy: f.buy ?? 'none' }); onSent(); } else setErr(r.message);
  }
  return (
    <form className="tct-feedback" onSubmit={send} aria-labelledby="tct-fb-h">
      <h3 id="tct-fb-h">Quick feedback <small>(no email needed)</small></h3>
      <fieldset className="tct-stars"><legend>How fun was it?</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={n <= f.fun ? 'on' : ''}>
            <input type="radio" name="tct-fun" value={n} checked={f.fun === n} onChange={() => setF((x) => ({ ...x, fun: n }))} />
            <span aria-hidden="true">★</span><span className="tct-sr">{n} of 5</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="tct-chips"><legend>What was confusing?</legend>
        {CONFUSING.map(([v, t]) => (
          <label key={v}><input type="checkbox" checked={f.confusing.includes(v)} onChange={() => toggle(v)} /><span>{t}</span></label>
        ))}
      </fieldset>
      <fieldset className="tct-chips"><legend>Would you buy the physical cards?</legend>
        {BUY.map(([v, t]) => (
          <label key={v}><input type="radio" name="tct-buy" checked={f.buy === v} onChange={() => setF((x) => ({ ...x, buy: v }))} /><span>{t}</span></label>
        ))}
      </fieldset>
      <label className="tct-fb-text">Anything else? <small>(optional)</small>
        <textarea rows={2} maxLength={TEXT_MAX} value={f.text} onChange={(e) => setF((x) => ({ ...x, text: e.target.value }))} />
      </label>
      <input ref={hp} name="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" className="tct-hp-trap" />
      <div className="tct-row">
        <button className="tct-btn primary" type="submit" disabled={!canSendFeedback(f) || sending}>{sending ? 'Sending...' : 'Send'}</button>
        <button className="tct-btn ghost" type="button" onClick={onSkip}>Skip</button>
      </div>
      {err && <p className="tct-form-err" role="alert">{err}</p>}
    </form>
  );
}

function WishlistStep({ won, onDone }: { won: boolean; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'ok'>('idle');
  const [err, setErr] = useState<string | null>(null);
  const startedAt = useRef(performance.now());
  const hp = useRef<HTMLInputElement>(null);
  const head = useRef<HTMLParagraphElement>(null);
  useEffect(() => head.current?.focus({ preventScroll: true }), []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('sending'); setErr(null);
    const r = await postSubscribe({ email: email.trim(), source: 'tct-play' }, { hp: hp.current?.value ?? '', startedAt: startedAt.current });
    if (r.ok) { setState('ok'); track('tct_signup', { context: won ? 'win' : 'loss' }); } else { setState('idle'); setErr(r.message); }
  }
  if (state === 'ok') return <p className="tct-thanks" role="status">You are on the wishlist. We will email you at launch, with your free promo card.</p>;
  return (
    <form className="tct-signup" onSubmit={submit}>
      <p className="tct-thanks" tabIndex={-1} ref={head}>Thanks, Captain! Join the wishlist? Get launch news and a free promo card.</p>
      <label htmlFor="tct-email">Email <small>(optional)</small></label>
      <div className="tct-row">
        <input id="tct-email" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="tct-btn primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending...' : 'Join'}</button>
      </div>
      <input ref={hp} name="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" className="tct-hp-trap" />
      <button className="tct-btn ghost" type="button" onClick={onDone}>No thanks</button>
      {err && <p className="tct-form-err" role="alert">{err}</p>}
    </form>
  );
}
