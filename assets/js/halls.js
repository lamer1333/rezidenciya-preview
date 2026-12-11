/* Home hero: three marble halls of one enfilade (navy → burgundy → emerald).
   Scrolling walks forward: each hall pushes in toward its central doorway while the next hall
   appears through it. Reduced motion keeps the first hall still. */
const hero = document.querySelector('.hero--halls');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (hero && !reduced) {
  const halls = [...hero.querySelectorAll('.hall')];
  const copy = hero.querySelector('.hero__copy');
  const n = halls.length;
  const clamp = v => Math.min(Math.max(v, 0), 1);
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // in-out cubic, slow at both ends
  const PUSH = 0.85;       // how far the camera walks toward a doorway (scale 1 → 1.85)
  const HAND = 0.42;       // last part of a hall's walk during which the next hall comes through the door
  const DWELL = 0.6;       // the last hall stays on screen a little before the page continues
  const lines = [...hero.querySelectorAll('.hall-line')];

  let ticking = false;
  const update = () => {
    ticking = false;
    const r = hero.getBoundingClientRect();
    const span = hero.offsetHeight - innerHeight;
    if (r.bottom < 0 || span <= 0) return;
    const p = clamp(-r.top / span) * (n - 1 + DWELL);   // 0 … n-1+DWELL: which doorway we are walking toward
    halls.forEach((h, i) => {
      const local = clamp(p - i);                       // this hall's own walk, 0 → 1
      const arrive = clamp((p - (i - 1) - (1 - HAND)) / HAND); // fade in while the previous hall reaches its door
      const scale = i === n - 1 ? 1 + 0.14 * clamp((p - i) / DWELL) : 1 + PUSH * ease(local);
      const fromDoor = i === 0 ? 1 : 0.62 + 0.38 * ease(arrive); // the next hall grows out of the doorway
      h.style.opacity = i === 0 ? '1' : ease(arrive).toFixed(3);
      h.style.transform = `scale(${(scale * fromDoor).toFixed(4)})`;
    });
    // a line speaks in each later hall: rises in as the hall arrives, rises out as the walk goes on
    lines.forEach(l => {
      const at = +l.dataset.at;
      const inn = clamp((p - (at - 0.2)) / 0.25);
      const out = at === n - 1 ? 0 : clamp((p - (at + 0.4)) / 0.25);
      l.style.opacity = (inn * (1 - out)).toFixed(3);
      l.style.transform = `translateY(${((1 - inn) * 40 - out * 40).toFixed(1)}px)`;
    });
    if (copy) {
      const c = clamp(p / 0.55);
      copy.style.opacity = (1 - c).toFixed(3);
      copy.style.transform = `translateY(${(c * -48).toFixed(1)}px)`;
      copy.style.visibility = c >= 1 ? 'hidden' : '';
    }
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  update();
}
