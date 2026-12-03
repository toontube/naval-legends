// Card motion for the TIN CANS & TITANS card pages: grid reveal on scroll and the flip lift.
// Transform and opacity only. Content stays visible if this script never runs:
// the hidden start state only exists under .js-reveal, which this script adds.
const STEP = 50; // ms between cards that enter the viewport together
const CAP = 300; // longest wait for any one card

export const revealDelay = (i: number) => Math.min(i * STEP, CAP);

const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initReveal(grid: HTMLElement | null) {
  if (!grid || !('IntersectionObserver' in window)) return;
  grid.classList.add('js-reveal');
  const io = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e, i) => {
      const el = e.target as HTMLElement;
      el.style.transitionDelay = `${revealDelay(i)}ms`;
      el.classList.add('is-in');
      el.addEventListener('transitionend', () => { el.style.transitionDelay = ''; }, { once: true });
      io.unobserve(el);
    });
  }, { rootMargin: '0px 0px -40px 0px' });
  for (const t of grid.children) io.observe(t);
}

// A card lifts off the table while it turns over, then settles. Pairs with the CSS rotate.
// Restarts cleanly on a second click; never blocks input.
export function liftCard(el: HTMLElement) {
  if (reduce() || !el.animate) return;
  const css = getComputedStyle(el);
  const opts = { duration: parseFloat(css.getPropertyValue('--duration-flip')) || 600, easing: css.getPropertyValue('--ease-flip').trim() || 'ease-in-out' };
  el.getAnimations().forEach((a) => a.id === 'lift' && a.cancel());
  el.animate([{ transform: 'none' }, { transform: 'translateY(-6px) scale(1.04)', offset: 0.45 }, { transform: 'none' }], { ...opts, id: 'lift' });
  const shadow = el.querySelector<HTMLElement>(':scope > .lift-shadow');
  shadow?.animate([{ opacity: 0 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], opts);
}
