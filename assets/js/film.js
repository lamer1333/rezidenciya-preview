/* Home hero: a scroll-scrubbed film (the principle of the «arrival palace» reference).
   The film never plays by itself: its playhead is the scroll position, eased so a wheel's notches
   become one move. Seeks are asked in whole frames, one at a time. The daylight take is graded into
   the residence's rooms as you walk: navy at the entrance, burgundy in the middle, emerald at the statue.
   Lines of type are tied to moments of the walk and stand where the picture is quiet: the left wall,
   then the dark floor; the lit doorway and the statue stay free. Reduced motion: first frame, title only. */
const hero = document.querySelector('.hero--film');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (hero) {
  const v = hero.querySelector('.film');
  const tint = hero.querySelector('.film__tint');
  const dusk = hero.querySelector('.film__dusk');
  const copy = hero.querySelector('.hero__copy');
  const cue = hero.querySelector('.scroll-cue');
  const lines = [...hero.querySelectorAll('.film-line')].map(el => ({ el, b: el.dataset.beat.split(',').map(Number) }));
  const FPS = 50;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const arrive = t => 1 - Math.pow(1 - clamp(t), 3);      // settles into place
  const leave = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  // the walk: slow start, even middle, slow arrival at the statue
  const walk = p => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2) * 0.35 + p * 0.65;
  // the rooms the camera passes through, as tint colours over the graded film
  const ROOMS = [[11, 20, 38], [42, 13, 23], [10, 38, 32]];
  const roomAt = p => {
    const x = clamp(p) * (ROOMS.length - 1), i = Math.min(Math.floor(x), ROOMS.length - 2), f = x - i;
    return ROOMS[i].map((c, k) => Math.round(c + (ROOMS[i + 1][k] - c) * f));
  };

  // wake the decoder so a seek shows a frame even on phones that do not preload video
  // the page shows first; the full film is fetched once everything else has loaded (needs a server with Range: nginx has it)
  addEventListener('load', () => { v.preload = 'auto'; }, { once: true });
  const wake = () => { v.muted = true; v.setAttribute('muted', ''); const r = v.play(); if (r) r.then(() => v.pause()).catch(() => {}); };
  wake();
  addEventListener('pointerup', wake, { once: true, passive: true });
  addEventListener('touchend', wake, { once: true, passive: true });

  if (reduced) {
    v.addEventListener('loadedmetadata', () => { v.currentTime = 0.04; }, { once: true });
    tint.style.background = `rgb(${ROOMS[0].join(',')})`;
  } else {
    let actual = -1, running = false, frame = 0, lastT = 0, zoom = 0;
    const last = new WeakMap();
    const set = (el, prop, val) => { let m = last.get(el); if (!m) last.set(el, (m = {})); if (m[prop] !== val) { m[prop] = val; el.style.setProperty(prop, val); } };
    const beat = now => {
      if (!running) return;
      frame = requestAnimationFrame(beat);
      const dt = lastT ? Math.min(64, now - lastT) : 16.7; lastT = now;
      const follow = coarse ? 0.5 : 1 - Math.pow(1 - 0.18, dt / 16.7); // touch scroll is already smooth and 1:1
      const r = hero.getBoundingClientRect(), span = hero.offsetHeight - innerHeight;
      if (span <= 0) return;
      const goal = clamp(-r.top / span);
      if (actual < 0) actual = goal;
      actual += (goal - actual) * follow;
      if (Math.abs(goal - actual) < 0.0004) actual = goal;
      const p = actual;

      // the playhead, in whole frames, never while a seek is still landing
      if (v.readyState >= 1 && v.duration) {
        const t = Math.min(v.duration - 3 / FPS, walk(p) * v.duration); // the file's very last frame is black
        const ft = (Math.floor(t * FPS) + 0.5) / FPS;
        if (!v.seeking && Math.abs(v.currentTime - ft) > 0.5 / FPS) v.currentTime = ft;
      }
      // a slow push toward the doorway carries the walk further than the take alone
      zoom = p;
      set(v, 'transform', `scale(${(1 + 0.42 * leave(zoom)).toFixed(4)})`); // the walk arrives close to the statue
      set(tint, 'background-color', `rgb(${roomAt(p).join(',')})`);

      // the title leaves as the walk begins; the lines arrive and leave at their moments
      const c = leave(p / 0.2);
      set(copy, 'opacity', (1 - c).toFixed(3));
      set(copy, 'transform', `translate3d(0, ${(-40 * c).toFixed(1)}px, 0)`);
      set(copy, 'visibility', c >= 1 ? 'hidden' : 'visible');
      if (cue) set(cue, 'opacity', (1 - clamp(p / 0.06)).toFixed(3));
      let shade = 0;
      lines.forEach(({ el, b }) => {
        const inn = arrive((p - b[0]) / (b[1] - b[0])), out = leave((p - b[2]) / (b[3] - b[2]));
        const vis = inn * (1 - out);
        shade = Math.max(shade, vis);
        set(el, 'opacity', vis.toFixed(3));
        set(el, 'transform', `translate3d(0, ${((1 - inn) * 24 - out * 12).toFixed(1)}px, 0)`);
        set(el, 'filter', vis > 0.99 || vis < 0.01 ? 'none' : `blur(${((1 - inn) * 3 + out * 1.5).toFixed(2)}px)`);
      });
      // the whole frame loses a little light while a line is read, instead of a patch behind the words
      set(dusk, 'opacity', (0.32 * shade).toFixed(3));
    };
    const start = () => { if (!running) { running = true; lastT = 0; frame = requestAnimationFrame(beat); } };
    const stop = () => { running = false; cancelAnimationFrame(frame); };
    new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()), { rootMargin: '30% 0px' }).observe(hero);
  }
}
