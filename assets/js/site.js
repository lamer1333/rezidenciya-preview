/* «Резиденция Событий» — shared behaviour for every page.
   Smooth scroll (Lenis), image reveals (IntersectionObserver); headings rise in with CSS,
   header state, full-screen menu, mobile «Написать» pill, phone copy, project filters, brief form.
   Everything degrades: with JS off the pages are complete and readable. */
(() => {
  const doc = document.documentElement;
  doc.classList.add('js');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(pointer: fine)').matches;

  /* ---------- Smooth scroll ---------- */
  let lenis = null, wheelGate = null; // wheelGate: the section lock decides what each wheel event does
  if (!reduced && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.1, smoothWheel: true, syncTouch: false, virtualScroll: d => (wheelGate ? wheelGate(d) : true) });
    const raf = t => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf);
    document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
      const id = a.getAttribute('href'); if (id.length < 2) return;
      const el = document.querySelector(id); if (!el) return;
      e.preventDefault(); lenis.scrollTo(el, { offset: -80, duration: Math.min(0.9, Math.max(0.5, Math.abs(el.getBoundingClientRect().top) / innerHeight * 0.4)), easing: t => 1 - Math.pow(1 - t, 3) });
    }));
  }
  window.__lenis = lenis;

  /* ---------- Statement pages lock section by section, smoothly ----------
     Pages marked <main data-lock> (home, hubs, event pages, founder, price).
     - A section that fits one screen is a stop: one wheel gesture glides straight to the next (or previous)
       section; the rest of that gesture (trackpad momentum) is swallowed, so one gesture = one section.
     - A section taller than the screen is read freely. Arriving from above lands on its start, arriving
       from below lands on its end; once its end is on screen the next gesture moves on to the next section.
     - Keyboard and scrollbar scrolling settle onto the nearest sensible stop when they come to rest.
     Desktop/laptop with mouse or trackpad only; phones, touch and reduced motion scroll freely, and the
     page never moves while a form field has focus. */
  const fits = matchMedia('(min-width: 1024px) and (min-height: 600px) and (pointer: fine)');
  const lockMain = document.querySelector('main[data-lock]');
  if (lenis && lockMain) {
    let snapping = false, swallow = false, lastInput = 0, idle = 0, rest = scrollY;
    const homeHero = lockMain.querySelector('.hero--halls, .hero--film');
    const HALL_STOPS = [1.2, 2.3], WALK = 2.6;          // stops in the home hall walk (see halls.js)
    const blocked = () => !fits.matches || document.documentElement.classList.contains('menu-open')
      || (document.activeElement && document.activeElement.matches('input, textarea, select'));
    const layout = () => {
      const vh = innerHeight, end = document.documentElement.scrollHeight - vh, segs = [];
      [...lockMain.querySelectorAll(':scope > section'), ...document.querySelectorAll('main ~ .cta-band')].forEach(el => {
        const top = Math.round(el.getBoundingClientRect().top + scrollY), h = el.offsetHeight;
        if (el === homeHero) {
          const span = h - vh, marks = el.dataset.stops ? el.dataset.stops.split(',').map(Number) : HALL_STOPS.map(p => p / WALK);
          const pts = [top, ...marks.map(p => Math.round(top + span * p)), top + h];
          for (let i = 0; i < pts.length - 1; i++) segs.push({ top: pts[i], bottom: pts[i + 1], fits: true, walk: true });
        } else if (h < vh * 0.5 && segs.length) {        // a thin strip (price line…) belongs to the section above it
          const last = segs[segs.length - 1]; if (last.walk) { segs.push({ top, bottom: top + h, fits: true }); return; } last.bottom = top + h; last.fits = last.bottom - last.top <= vh * 1.08;
        } else segs.push({ top, bottom: top + h, fits: h <= vh * 1.08 });
      });
      return { vh, end, segs };
    };
    const startOf = s => s.top;                          // where a section is read from
    const endOf = (s, vh) => s.fits ? s.top : Math.max(s.top, s.bottom - vh); // where it is left from
    const ease = t => 1 - Math.pow(1 - t, 3);
    let byHand = true, lastWheel = -1e9; // was the running glide started by a gesture (true) or by a tidy-up (false)
    const glide = (target, hand = true) => {
      const y = lenis.scroll, vh = innerHeight;
      if (Math.abs(target - y) < 2) { rest = target; return; }
      snapping = true; byHand = hand;
      lenis.scrollTo(target, {
        duration: Math.min(1.1, Math.max(0.25, Math.abs(target - y) / vh * 0.95)), easing: ease, force: true,
        onComplete: () => { snapping = false; rest = target; },
      });
      setTimeout(() => { if (snapping) { snapping = false; rest = lenis.scroll; } }, 1500);
    };
    // where one gesture in direction dir leads from y; null = scroll freely (inside a long section)
    const decide = (dir, y) => {
      const { vh, end, segs } = layout();
      const i = segs.findLastIndex(s => s.top <= y + 2);
      const cur = segs[i], prev = segs[i - 1], next = segs[i + 1];
      const clampEnd = v => Math.min(v, end);
      if (!cur) return dir > 0 ? clampEnd(segs[0] ? segs[0].top : end) : null;
      if (!cur.fits) {
        const stop = Math.min(endOf(cur, vh), end);
        if (dir > 0) return y >= stop - 2 ? clampEnd(next ? startOf(next) : end) : Math.min(y + vh * 0.85, stop);
        return y <= cur.top + 2 ? (prev ? endOf(prev, vh) : 0) : Math.max(y - vh * 0.85, cur.top);
      }
      if (dir > 0) return y < cur.top - 2 ? cur.top : clampEnd(next ? startOf(next) : end);
      if (y > cur.top + 2) return cur.top;               // back to the start of the current section
      return prev ? endOf(prev, vh) : 0;
    };
    wheelGate = ({ deltaY, event }) => {
      if (blocked() || !event || event.type !== 'wheel') return true;
      const now = performance.now(), gap = now - lastInput; lastInput = now; lastWheel = now;
      if (snapping && byHand) return false;              // gliding: this gesture is spent
      if (snapping) { snapping = false; swallow = false; } // a tidy-up never holds against the hand
      if (swallow && gap < 220) return false;            // momentum tail of the gesture that started the glide
      swallow = false;
      const dir = Math.sign(deltaY); if (!dir) return true;
      const target = decide(dir, lenis.scroll);
      if (target === null) return true;                  // free reading inside a long section
      swallow = true; glide(target); return false;
    };
    // keyboard, scrollbar or free reading that comes to rest: tidy onto a stop when it makes sense
    const settle = () => {
      if (blocked() || snapping || performance.now() - lastWheel > 1600) { rest = lenis.scroll; return; } // not a wheel: leave it
      const y = lenis.scroll, delta = y - rest; rest = y;
      if (Math.abs(delta) < 4) return;
      const { vh, end, segs } = layout();
      const cur = segs.filter(s => s.top <= y + 2).pop();
      if (!cur) return;
      if (!cur.fits) {                                   // long section: read freely; if reading ran past its end,
        if (y + vh > cur.bottom + 4) glide(Math.min(endOf(cur, vh), end), false); // line its last lines up with the screen bottom;
        return;                                          // the next gesture moves on
      }
      if (y > cur.top + 2) glide(delta > 0 && y - cur.top > vh * 0.3 ? Math.min(cur.bottom, end) : cur.top, false);
    };
    lenis.on('scroll', () => { if (snapping) return; clearTimeout(idle); idle = setTimeout(settle, 180); });
  }

  /* ---------- Room index on locked pages (desktop): where you are, and a jump to any room ---------- */
  if (lockMain) {
    const rooms = [...lockMain.querySelectorAll(':scope > section')].filter(sec => sec.offsetHeight > innerHeight * 0.5);
    if (rooms.length > 2) {
      const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
      const nav = document.createElement('nav');
      nav.className = 'room-index is-away'; nav.setAttribute('aria-label', 'Разделы страницы');
      nav.innerHTML = `<ol>${rooms.map((sec, i) => {
        const h = sec.querySelector('h1, h2'); const name = h ? h.textContent.replace(/\s+/g, ' ').trim() : `Раздел ${i + 1}`;
        return `<li><button type="button" aria-label="${ROMAN[i] || i + 1}. ${name.replace(/"/g, '&quot;')}" data-label="${name.replace(/"/g, '&quot;')}">${ROMAN[i] || i + 1}</button></li>`;
      }).join('')}</ol>`;
      lockMain.prepend(nav);
      const buttons = [...nav.querySelectorAll('button')];
      buttons.forEach((b, i) => b.addEventListener('click', () => (lenis ? lenis.scrollTo(rooms[i], { duration: 0.9, easing: t => 1 - Math.pow(1 - t, 3) }) : rooms[i].scrollIntoView({ behavior: 'smooth' }))));
      const mark = () => {
        const mid = innerHeight * 0.45; let cur = 0;
        rooms.forEach((sec, i) => { if (sec.getBoundingClientRect().top <= mid) cur = i; });
        buttons.forEach((b, i) => b.setAttribute('aria-current', i === cur ? 'true' : 'false'));
        nav.classList.toggle('is-away', rooms[0].getBoundingClientRect().bottom > innerHeight * 0.4); // not over the opening statue
      };
      addEventListener('scroll', mark, { passive: true }); mark();
    }
  }

  /* ---------- Header ---------- */
  const header = document.querySelector('.site-header');
  const onScroll = () => header && header.classList.toggle('is-solid', scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* ---------- Full-screen menu ---------- */
  const menu = document.getElementById('menu');
  const openers = document.querySelectorAll('[data-menu-open]');
  const closer = menu && menu.querySelector('[data-menu-close]');
  let lastFocus = null;
  function openMenu() {
    lastFocus = document.activeElement;
    menu.classList.add('is-open'); menu.removeAttribute('inert'); menu.setAttribute('aria-hidden', 'false');
    doc.classList.add('menu-open'); lenis && lenis.stop();
    openers.forEach(b => b.setAttribute('aria-expanded', 'true'));
    setTimeout(() => (menu.querySelector('.menu-list a') || closer).focus(), 60);
  }
  function closeMenu() {
    menu.classList.remove('is-open'); menu.setAttribute('inert', ''); menu.setAttribute('aria-hidden', 'true');
    doc.classList.remove('menu-open'); lenis && lenis.start();
    openers.forEach(b => b.setAttribute('aria-expanded', 'false'));
    lastFocus && lastFocus.focus();
  }
  if (menu) {
    openers.forEach(b => b.addEventListener('click', openMenu));
    closer && closer.addEventListener('click', closeMenu);
    menu.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeMenu();
      if (e.key !== 'Tab') return;
      const f = [...menu.querySelectorAll('a, button')].filter(el => el.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => { if (a.getAttribute('href').startsWith('#')) closeMenu(); }));
  }

  /* ---------- Mobile «Написать» pill: hide where contacts are already on screen ---------- */
  const pill = document.querySelector('.write-pill');
  const quiet = document.querySelectorAll('.cta-band, .site-footer, .contact-page, .hero__copy .btn-row, .page-hero .btn-row, .contact-aside, .examples, .price-card, .testimonial figcaption, main .btn--solid');
  if (pill && 'IntersectionObserver' in window) {
    const seen = new Set();
    let reading = false, lastY = scrollY;
    const show = () => { const hide = seen.size > 0 || reading; pill.classList.toggle('is-hidden', hide); pill.toggleAttribute('inert', hide); };
    const io = new IntersectionObserver(es => {
      es.forEach(e => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
      show();
    }, { threshold: 0.15 });
    quiet.forEach(el => io.observe(el));
    // reading downwards: the pill steps aside so it never sits on the text; a move back up brings it back
    addEventListener('scroll', () => {
      const y = scrollY;
      if (Math.abs(y - lastY) < 6) return;
      reading = y > lastY && y > innerHeight * 0.5; lastY = y; show();
    }, { passive: true });
    show(); // it comes back only when the reader scrolls up, never on its own over the text
  }

  /* ---------- «Написать Джемме»: a chooser in place (Telegram / WhatsApp / phone / brief) ---------- */
  const chooser = document.getElementById('chooser');
  if (chooser && typeof chooser.showModal === 'function') {
    let opener = null;
    const close = () => { chooser.classList.remove('is-open'); setTimeout(() => chooser.close(), reduced ? 0 : 160); };
    document.querySelectorAll('[data-chooser]').forEach(a => a.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // new tab still goes to the page
      e.preventDefault(); opener = a;
      if (lenis) lenis.stop();
      chooser.showModal(); requestAnimationFrame(() => chooser.classList.add('is-open'));
      const first = chooser.querySelector('.btn'); first && first.focus();
    }));
    chooser.addEventListener('close', () => { chooser.classList.remove('is-open'); if (lenis) lenis.start(); opener && opener.focus(); });
    chooser.addEventListener('cancel', e => { e.preventDefault(); close(); });
    chooser.querySelector('[data-chooser-close]').addEventListener('click', close);
    chooser.addEventListener('click', e => { if (e.target === chooser) close(); }); // a tap on the backdrop
    chooser.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setTimeout(close, 0)));
  }

  /* ---------- Phone: copy on desktop, dial on touch ---------- */
  document.querySelectorAll('[data-phone]').forEach(btn => {
    btn.addEventListener('click', e => {
      if (!finePointer || !navigator.clipboard) return;
      e.preventDefault();
      const status = btn.closest('[data-contact-group]')?.querySelector('.copy-status');
      navigator.clipboard.writeText(btn.dataset.phone)
        .then(() => { if (status) { status.textContent = 'Номер скопирован: ' + btn.dataset.phone; setTimeout(() => (status.textContent = ''), 4000); } })
        .catch(() => { location.href = btn.href; });
    });
  });

  /* ---------- Project filters ---------- */
  const filterBar = document.querySelector('[data-filters]');
  if (filterBar) {
    const items = document.querySelectorAll('[data-kind]');
    filterBar.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      filterBar.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      const k = b.dataset.filter;
      let shown = 0;
      items.forEach(it => { it.hidden = k !== 'all' && it.dataset.kind !== k; if (!it.hidden) shown++; });
      const st = document.querySelector('[data-filter-status]');
      if (st) st.textContent = 'Показано проектов: ' + shown;
      window.dispatchEvent(new Event('scroll'));
    });
  }

  /* ---------- Brief form (front-end only; delivery is wired by the backend) ---------- */
  const form = document.querySelector('form.brief');
  /* F15 the brief keeps its draft through a reload or a tap on the menu (session only, cleared on send) */
  if (form) {
    const KEY = 'brief-draft';
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) || '{}');
      Object.entries(saved).forEach(([name, val]) => {
        form.querySelectorAll(`[name="${name}"]`).forEach(el => {
          if (el.type === 'radio' || el.type === 'checkbox') el.checked = [].concat(val).includes(el.value);
          else el.value = val;
        });
      });
    } catch (e) { /* storage unavailable: nothing to restore */ }
    form.addEventListener('input', () => {
      try {
        const data = {};
        new FormData(form).forEach((v, k) => { if (k === 'consent') return; data[k] = k in data ? [].concat(data[k], v) : v; });
        sessionStorage.setItem(KEY, JSON.stringify(data));
      } catch (e) { /* storage full or blocked */ }
    });
    form.addEventListener('brief:sent', () => { try { sessionStorage.removeItem(KEY); } catch (e) {} });
  }
  if (form) {
    const status = form.querySelector('.brief__status');
    const req = [...form.querySelectorAll('[data-required]')];
    // an error text is linked to its field only while the error is shown (otherwise it would be read out in advance)
    req.forEach(f => { const i = f.querySelector('input, textarea'); i.dataset.err = i.getAttribute('aria-describedby') || ''; i.removeAttribute('aria-describedby'); });
    const check = f => {
      const input = f.querySelector('input, textarea');
      let ok = true;
      if (input.type === 'checkbox') ok = input.checked;
      else if (input.dataset.kind === 'contact') { const v = input.value.trim(); ok = /^@?[A-Za-z0-9_]{5,32}$/.test(v) || v.replace(/\D/g, '').length >= 10; }
      else ok = input.value.trim().length > 0;
      ok ? f.removeAttribute('data-invalid') : f.setAttribute('data-invalid', '');
      input.setAttribute('aria-invalid', String(!ok));
      if (input.dataset.err) ok ? input.removeAttribute('aria-describedby') : input.setAttribute('aria-describedby', input.dataset.err);
      return ok;
    };
    req.forEach(f => f.querySelector('input, textarea').addEventListener(f.querySelector('[type=checkbox]') ? 'change' : 'input', () => {
      if (f.hasAttribute('data-invalid')) check(f);
      if (!form.querySelector('[data-invalid]')) status.textContent = '';
    }));
    req.forEach(f => { const i = f.querySelector('input, textarea'); if (i.type !== 'checkbox') i.addEventListener('blur', () => { if (i.value.trim()) check(f); }); });
    /* U2 while the form is not connected, nothing typed is lost: the brief goes into WhatsApp as text, and can be copied for Telegram */
    const briefText = () => {
      const fd = new FormData(form), out = [];
      const add = (k, label) => { const v = fd.getAll(k).filter(Boolean).join(', ').trim(); if (v) out.push(label + ': ' + v); };
      add('segment', 'Для кого'); add('occasion', 'Повод'); add('date', 'Дата'); add('place', 'Город/площадка'); add('guests', 'Гостей'); add('budget', 'Бюджет'); add('vision', 'Замысел'); add('name', 'Имя'); add('contact', 'Контакт'); add('channel', 'Удобнее');
      return 'Здравствуйте, Джемма! Бриф с сайта.\n' + out.join('\n');
    };
    const handoff = (lead) => {
      const panel = form.parentElement.querySelector('.brief-handoff'), box = panel && panel.querySelector('[data-handoff-actions]');
      if (panel && box) {
        const wa = document.querySelector('a[href^="https://wa.me"]'), tg = document.querySelector('a[href^="https://t.me"]'), ph = document.querySelector('a[href^="tel:"]');
        const pick = (new FormData(form).get('channel') || '').toString();
        const items = [];
        if (wa) items.push({ k: 'WhatsApp', html: '<a class="btn" href="' + wa.href.split('?')[0] + '?text=' + encodeURIComponent(briefText()) + '" target="_blank" rel="noopener">Отправить бриф в WhatsApp</a>' });
        if (tg) items.push({ k: 'Telegram', html: '<button class="btn" type="button" data-copy-brief>Скопировать бриф и открыть Telegram</button>' });
        if (ph) items.push({ k: 'Звонок', html: '<a class="btn" href="' + ph.getAttribute('href') + '">Позвонить Джемме</a>' });
        items.sort((a, b) => (b.k === pick) - (a.k === pick)); // the channel the visitor chose comes first
        box.innerHTML = items.map((it, i) => i === 0 ? it.html.replace('class="btn"', 'class="btn btn--solid"') : it.html).join('');
        const btn = box.querySelector('[data-copy-brief]');
        if (btn) btn.addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(briefText()); btn.textContent = 'Скопировано — вставьте в чат'; } catch (err) { btn.textContent = 'Не удалось скопировать'; }
          window.open(tg.href, '_blank', 'noopener');
        });
        form.dataset.state = 'handoff'; status.textContent = '';
        panel.querySelector('[data-handoff-back]').onclick = () => { form.dataset.state = ''; form.querySelector('button[type=submit]').focus(); };
        panel.focus();
        return;
      }
      const wa = document.querySelector('a[href^="https://wa.me"]'), tg = document.querySelector('a[href^="https://t.me"]');
      const waHref = wa ? wa.href.split('?')[0] + '?text=' + encodeURIComponent(briefText()) : '';
      status.innerHTML = lead + ' ' + (waHref ? '<a href="' + waHref + '" target="_blank" rel="noopener">Отправить бриф в WhatsApp</a>' : '') + (tg ? ' · <button type="button" class="linklike" data-copy-brief>Скопировать бриф для Telegram</button>' : '');
      const btn = status.querySelector('[data-copy-brief]');
      if (btn) btn.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(briefText()); btn.textContent = 'Скопировано — вставьте в Telegram'; window.open(tg.href, '_blank', 'noopener'); }
        catch (err) { btn.textContent = 'Не удалось скопировать'; }
      });
    };
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const bad = req.filter(f => !check(f));
      if (bad.length) {
        const names = bad.map(f => ({ name: 'имя', contact: 'контакт', consent: 'согласие' })[f.querySelector('input, textarea').name] || 'поле');
        status.textContent = (bad.length === 1 ? 'Заполните поле: ' : 'Заполните поля (' + bad.length + '): ') + names.join(', ') + '.';
        bad[0].querySelector('input, textarea').focus(); return;
      }
      const endpoint = form.dataset.endpoint;
      if (!endpoint) { // not wired yet: never fake a success
        form.dataset.state = 'error';
        handoff('Форма ещё не подключена — ваш бриф не потеряется:');
        return;
      }
      form.dataset.state = 'sending'; status.textContent = 'Отправляем…';
      try {
        const r = await fetch(endpoint, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
        if (!r.ok) throw new Error(String(r.status));
        form.dataset.state = 'sent';
        form.dispatchEvent(new Event('brief:sent'));
        const ok = form.nextElementSibling; ok && ok.focus && ok.focus();
      } catch (err) {
        form.dataset.state = 'error';
        handoff('Не получилось отправить — ваш бриф не потеряется:');
      }
    });
  }

  /* ---------- Scroll motion ----------
     Rows surface bottom-to-top once as they enter; statues slide in from their side and keep a slow drift. */
  const motionOk = !reduced && !navigator.webdriver;
  let fadeEls = motionOk ? [...document.querySelectorAll('.rows li, .case-row, .included li, .process li, .faq details, .factors li, .playbill li, .bigquote, .testimonial, .tri section, .logos li, .statement, .price-row')] : [];
  // a block inside another moving block would move twice: only the outermost one moves
  fadeEls = fadeEls.filter(el => !fadeEls.some(o => o !== el && o.contains(el)));
  const arts = motionOk ? [...document.querySelectorAll('[data-art]')] : [];
  if (fadeEls.length || arts.length) {
    let ticking = false;
    const clamp = v => Math.min(Math.max(v, 0), 1);
    const update = () => {
      ticking = false;
      const vh = innerHeight;
      const atEnd = scrollY + vh >= document.documentElement.scrollHeight - 4;
      const ps = fadeEls.map(el => atEnd ? 1 : clamp((vh * 0.98 - el.getBoundingClientRect().top) / (vh * 0.18)));
      // rows rise into place at full strength: text is never shown below its contrast, not even mid-scroll
      fadeEls.forEach((el, i) => { const p = ps[i]; el.style.transform = p < 1 ? `translateY(${((1 - p) * 14).toFixed(1)}px)` : ''; });
      fadeEls = fadeEls.filter((el, i) => ps[i] < 1);
      for (const el of arts) {
        const box = (el.closest('section') || el).getBoundingClientRect();
        if (box.bottom < 0 || box.top > vh) continue;
        const raw = clamp((vh - box.top) / (vh * 0.8));         // 0 → 1 while the section comes in
        const enter = 1 - Math.pow(1 - raw, 3);                  // glides in fast, settles slowly
        const drift = (box.top + box.height / 2 - vh / 2) / vh; // -1 … 1 around the centre
        const side = el.dataset.art;
        const x = side === 'left' ? (enter - 1) * 34 : side === 'right' ? (1 - enter) * 34 : 0;
        const y = side === 'top' ? (enter - 1) * 42 + drift * -10 : side === 'rise' ? (1 - enter) * 30 + drift * -6 : drift * -9; // statues move slower than the text: depth
        const turn = side === 'top' ? (1 - enter) * 5 : 0;      // a hanging figure swings a little as it lowers
        el.style.transform = `translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0)${turn ? ` rotate(${turn.toFixed(2)}deg)` : ''}`;
        el.style.opacity = (0.12 + 0.88 * enter).toFixed(3);
      }
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    addEventListener('resize', update);
    update();
  }

  /* ---------- Headings surface line by line; the price counts up once ---------- */
  const megas = document.querySelectorAll('.mega');
  const figures = document.querySelectorAll('.price__figure');
  if (motionOk && 'IntersectionObserver' in window) {
    const ho = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); ho.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    megas.forEach(m => ho.observe(m));
    const countUp = el => {
      const final = el.textContent;
      const nums = [...final.matchAll(/\d[\d\u00a0\u202f ]*\d(?:,\d+)?|\d(?:,\d+)?/g)];
      if (!nums.length) return;
      const sr = document.createElement('span'); sr.className = 'visually-hidden'; sr.textContent = final; el.after(sr); el.setAttribute('aria-hidden', 'true');
      const t0 = performance.now(), dur = 700;
      const step = now => {
        const k = Math.min((now - t0) / dur, 1), e = 1 - Math.pow(1 - k, 3);
        let out = '', last = 0;
        for (const m of nums) {
          const raw = m[0], dec = (raw.split(',')[1] || '').length;
          const val = parseFloat(raw.replace(/[\u00a0\u202f ]/g, '').replace(',', '.')) * (0.7 + 0.3 * e);
          out += final.slice(last, m.index) + val.toLocaleString('ru-RU', { minimumFractionDigits: dec, maximumFractionDigits: dec });
          last = m.index + raw.length;
        }
        el.textContent = k < 1 ? out + final.slice(last) : final;
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const fo = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { countUp(e.target); fo.unobserve(e.target); } }), { threshold: 0.6 });
    figures.forEach(f => fo.observe(f));
  } else megas.forEach(m => m.classList.add('is-in'));

  /* ---------- Logo carousel (same behaviour as Motion Primitives' InfiniteSlider, without React):
     an endless loop that eases to a slower speed on hover instead of stopping, and pauses off screen. ---------- */
  const marquees = motionOk ? document.querySelectorAll('.marquee') : [];
  marquees.forEach(m => {
    const track = m.querySelector('.marquee__track');
    if (!track) return;
    m.classList.add('is-driven');                 // switches off the CSS fallback animation
    const DURATION = 55, DURATION_ON_HOVER = 150;  // seconds for one full list to pass
    const reverse = m.dataset.reverse === 'true';
    let half = track.scrollWidth / 2, x = 0, v = half / DURATION, target = v, last = 0, raf = 0;
    const measure = () => { half = track.scrollWidth / 2; target = speed(); }; // runs on resize/load, after speed() below exists
    const frame = now => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0; last = now;
      v += (target - v) * Math.min(1, dt * 2.5); // ease between speeds
      x -= v * dt;
      if (-x >= half) x += half;
      track.style.transform = `translate3d(${(reverse ? -half - x : x).toFixed(2)}px, 0, 0)`;
      raf = requestAnimationFrame(frame);
    };
    let paused = false;
    // hover slowing is for a mouse only: on touch, :hover sticks after a tap
    const speed = () => paused ? 0 : half / (finePointer && m.matches(':hover') ? DURATION_ON_HOVER : DURATION);
    m.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') target = paused ? 0 : half / DURATION_ON_HOVER; });
    m.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') target = paused ? 0 : half / DURATION; });
    // WCAG 2.2.2: moving content gets a visible stop control; keyboard focus inside the band also holds it
    const btn = (m.closest('.marquee-block') || m).querySelector('.marquee__toggle');
    if (btn) {
      btn.hidden = false;
      btn.addEventListener('click', () => {
        paused = !paused; target = speed();
        btn.textContent = paused ? 'Запустить' : 'Остановить';
      });
    }
    m.addEventListener('focusin', () => { target = 0; });
    m.addEventListener('focusout', () => { target = speed(); });
    addEventListener('resize', measure);
    addEventListener('load', measure);
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !raf) { last = 0; raf = requestAnimationFrame(frame); }
      else if (!e.isIntersecting && raf) { cancelAnimationFrame(raf); raf = 0; }
    }).observe(m);
  });

  /* ---------- Reveals ---------- */
  const imgs = document.querySelectorAll('.reveal-img');
  if (!reduced && !navigator.webdriver && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
    imgs.forEach(i => io.observe(i));
  } else imgs.forEach(i => i.classList.add('is-in'));

})();
