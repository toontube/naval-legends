// Card hover tilt with a cursor glare (transitions-dev "card hover tilt").
// The pointer is tracked on the flat .t-tilt wrapper; the inner .t-tilt-card rotates.
// Mouse and trackpad only: off for touch, pen and reduced motion, so a finger scrolls and taps as usual.
const MAX = 12; // peak lean in degrees at the card edges

export function initTilt(root: ParentNode = document) {
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  for (const tilt of root.querySelectorAll<HTMLElement>('.t-tilt')) {
    const card = tilt.querySelector<HTMLElement>('.t-tilt-card');
    if (!card || tilt.dataset.tiltReady) continue;
    tilt.dataset.tiltReady = '1';
    const reset = () => {
      tilt.classList.remove('is-hover');
      card.classList.remove('is-tilting');
      card.style.setProperty('--tilt-rx', '0deg');
      card.style.setProperty('--tilt-ry', '0deg');
    };
    tilt.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !fine.matches || reduce.matches) return;
      const r = tilt.getBoundingClientRect();
      const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      tilt.classList.add('is-hover');
      card.classList.add('is-tilting');
      card.style.setProperty('--tilt-ry', `${((px - 0.5) * MAX).toFixed(2)}deg`);
      card.style.setProperty('--tilt-rx', `${((0.5 - py) * MAX).toFixed(2)}deg`);
      card.style.setProperty('--tilt-gx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--tilt-gy', `${(py * 100).toFixed(1)}%`);
    });
    tilt.addEventListener('pointerleave', reset);
    reduce.addEventListener('change', reset);
  }
}
