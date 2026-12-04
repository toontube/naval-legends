// One client for every form that posts to /api/subscribe: honeypot, time-to-submit and honest errors.
// The page decides what to send and what "done" looks like; this decides whether it really saved.

export type SubscribePayload = { email?: string; source: string; details?: Record<string, string | number | boolean> };
export type SubscribeResult = { ok: true } | { ok: false; message: string };

export const SAVE_FAILED = "Couldn't save, please try again.";

export function messageFor(status: number): string {
  if (status === 400) return 'Check the email address and try again.';
  if (status === 429) return 'Too many tries. Please wait a few minutes and try again.';
  return SAVE_FAILED;
}

/** Posts the payload with the form's bot-trap fields. Never resolves ok unless the server stored it. */
export async function postSubscribe(payload: SubscribePayload, trap: { hp: string; startedAt: number }): Promise<SubscribeResult> {
  try {
    const r = await fetch('/api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, hp: trap.hp, elapsed: Math.round(performance.now() - trap.startedAt) }),
    });
    return r.ok ? { ok: true } : { ok: false, message: messageFor(r.status) };
  } catch {
    return { ok: false, message: SAVE_FAILED };
  }
}

/**
 * Wires a <form> that contains an <input name="hp"> honeypot. `build` turns the form into the payload;
 * `onDone` gets the result so the page can show its own thanks or the error.
 */
export function wireSubscribeForm(
  form: HTMLFormElement | null,
  build: (form: HTMLFormElement) => SubscribePayload,
  onDone: (result: SubscribeResult) => void,
): void {
  if (!form) return;
  const startedAt = performance.now();
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"], button:not([type])');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button) button.disabled = true;
    const hp = (form.elements.namedItem('hp') as HTMLInputElement | null)?.value ?? '';
    const result = await postSubscribe(build(form), { hp, startedAt });
    if (!result.ok && button) button.disabled = false;
    onDone(result);
  });
}
