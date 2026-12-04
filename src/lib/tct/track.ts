// Analytics for the play page. Uses the GA4 gtag the site already loads; no email or personal data in params.
// Without gtag (local dev, blockers) the event is logged to the console so it can be checked.
export type TctEvent = 'tct_tutorial_start' | 'tct_tutorial_step' | 'tct_tutorial_complete' | 'tct_signup' | 'tct_ks_click' | 'tct_game_end' | 'tct_feedback';
export function track(event: TctEvent, params: Record<string, string | number> = {}) {
  const w = globalThis as { gtag?: (...a: unknown[]) => void; console: Console };
  if (typeof w.gtag === 'function') w.gtag('event', event, params);
  else w.console.info('[track]', event, params);
}
