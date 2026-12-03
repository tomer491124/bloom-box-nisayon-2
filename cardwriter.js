/* Bloom & Box – the greeting card writes itself.
   Built the anidoodle way (interactive.md): the art is a pure function of (tick, state), and the state is a fold of an
   append-only log of what was typed and when. The host owns time and the DOM; paper, envelope and card are baked once
   into sprites at mount; each frame composites them and writes the ink up to where the pen has reached.
   Typed text stays in the page: the log lives only in memory. Reduced motion: the card is out and the words simply appear. */
(() => {
  const W = 560, H = 420;                      // logical canvas
  const TPC = 3;                               // ticks the pen spends on one letter (20 letters a second)
  const RISE = 42;                             // ticks for the card to slide out of the envelope
  const FLAP = 22;                             // ticks for the flap to fold
  const STAMP = 16;                            // ticks for the wax seal to press
  let reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a11y-still');
  document.addEventListener('bb:a11y', e => { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || !!e.detail.still; });
  const C = { card: '#FBF8F1', env: '#EDE5D3', envShade: '#DCCFB4', envEdge: '#CDBE9E', green: '#1E3A2B', gold: '#B8941F', goldLight: '#D4AF37', goldDeep: '#8A6E14', guide: 'rgba(30,58,43,.10)', hint: 'rgba(30,58,43,.34)' };
  const CARD = { x: 60, w: 440, h: 300, topOut: 18, topIn: 196 };
  const POCKET = 268;                          // where the envelope's front pocket begins at the sides
  const FONT = 'Frank Ruhl Libre';

  /* seeded random: the paper grain is the same on every load */
  const rng = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

  /* ---------- the input log and its fold ---------- */
  // log: [{t, kind:'open'} | {t, kind:'text', text}] ; ticks never decrease
  function stateAt(log, tick) {
    let opened = -1, chars = [], ticks = [], sealed = -1, reopened = -1;
    for (const e of log) {
      if (e.t > tick) break;
      if (e.kind === 'open' && opened < 0) opened = e.t;
      if (e.kind === 'seal' && opened >= 0 && sealed < 0) sealed = e.t;
      if ((e.kind === 'text' || e.kind === 'open') && sealed >= 0) { reopened = e.t; opened = e.t + FLAP; sealed = -1; }
      if (e.kind === 'text') {
        if (opened < 0) opened = e.t;
        const next = [...e.text];
        let k = 0; while (k < chars.length && k < next.length && chars[k] === next[k]) k++;
        const nt = ticks.slice(0, k);
        for (let i = k; i < next.length; i++) {
          const prev = i ? nt[i - 1] : -Infinity;
          nt.push(reduce ? e.t : Math.max(e.t + TPC, prev + TPC));   // when the pen finishes letter i
        }
        chars = next; ticks = nt;
      }
    }
    return { opened, chars, ticks, sealed, reopened };
  }

  /* ---------- layout: centred lines, right to left, size steps down to fit ---------- */
  function layout(ctx, chars) {
    const area = { cx: CARD.x + CARD.w / 2, w: CARD.w - 84, top: 62, bottom: POCKET - 6 };
    for (let size = 40; size >= 17; size -= 1) {
      ctx.font = `300 ${size}px "${FONT}", Georgia, serif`;
      const lh = Math.round(size * 1.42), lines = [];
      // words and spaces as runs of letters, with their index in the text; a typed line break forces a new line
      let cur = [], curStart = 0, i = 0;
      const push = () => { while (cur.length && /\s/.test(cur[cur.length - 1])) cur.pop(); lines.push({ start: curStart, chars: cur }); };
      while (i < chars.length) {
        if (chars[i] === '\n') { push(); cur = []; curStart = ++i; continue; }
        let j = i; const sp = /\s/.test(chars[i]); while (j < chars.length && chars[j] !== '\n' && /\s/.test(chars[j]) === sp) j++;
        const run = chars.slice(i, j);
        if (!sp && cur.some(c => !/\s/.test(c)) && ctx.measureText(cur.concat(run).join('')).width > area.w) { push(); cur = run.slice(); curStart = i; }
        else if (!cur.length && sp) { curStart = j; }
        else cur = cur.concat(run);
        i = j;
      }
      push();
      const total = lines.length * lh;
      if (total <= area.bottom - area.top || size === 17) {
        const y0 = area.top + Math.max(0, (area.bottom - area.top - total) / 2) + size;
        return { size, lh, lines: lines.map((l, k) => ({ ...l, str: l.chars.join(''), y: y0 + k * lh })), area };
      }
    }
  }

  /* ---------- bake: paper, envelope back, envelope front, card face (once per scale and style) ---------- */
  function sprite(scale, w, h, paint) {
    const c = document.createElement('canvas'); c.width = Math.ceil(w * scale); c.height = Math.ceil(h * scale);
    const x = c.getContext('2d'); x.scale(scale, scale); paint(x); return c;
  }
  function grain(x, w, h, seed, a) {
    const r = rng(seed); x.save(); x.globalAlpha = a;
    for (let i = 0; i < w * h / 26; i++) { x.fillStyle = r() < .5 ? '#000' : '#fff'; x.fillRect(r() * w, r() * h, 1, 1); }
    x.restore();
  }
  function sprig(x, cx, cy, s, col) {         // three gold leaves on a stem, the logo's hand
    x.save(); x.translate(cx, cy); x.scale(s, s); x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 1.4; x.lineCap = 'round';
    x.beginPath(); x.moveTo(0, 14); x.quadraticCurveTo(1, 2, 0, -12); x.stroke();
    for (const [dx, dy, a] of [[-1, -1, -0.9], [1, 5, 0.9], [-1, 9, -0.8]]) {
      x.save(); x.translate(dx, dy); x.rotate(a); x.beginPath(); x.ellipse(0, -6, 3, 7, 0, 0, Math.PI * 2); x.fill(); x.restore();
    }
    x.restore();
  }
  function bake(scale, style) {
    const back = sprite(scale, W, H, x => {
      x.fillStyle = 'rgba(30,58,43,.10)'; x.beginPath(); x.ellipse(W / 2, H - 14, 236, 10, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = C.envShade; x.fillRect(48, POCKET - 40, W - 96, H - POCKET + 28);
      x.fillStyle = C.envEdge; x.fillRect(48, POCKET - 40, W - 96, 2);
      grain(x, W, H, 7, .05);
    });
    const card = sprite(scale, CARD.w, CARD.h, x => {
      x.fillStyle = C.card; x.fillRect(0, 0, CARD.w, CARD.h);
      grain(x, CARD.w, CARD.h, 11, .045);
      if (style === 'gold') {
        x.strokeStyle = C.gold; x.lineWidth = 2; x.strokeRect(14, 14, CARD.w - 28, CARD.h - 28);
        x.strokeStyle = C.goldLight; x.lineWidth = .8; x.strokeRect(20, 20, CARD.w - 40, CARD.h - 40);
        for (const [cx, cy] of [[20, 20], [CARD.w - 20, 20]]) { x.fillStyle = C.gold; x.beginPath(); x.arc(cx, cy, 3, 0, Math.PI * 2); x.fill(); }
      } else {
        x.strokeStyle = 'rgba(30,58,43,.55)'; x.lineWidth = .8; x.strokeRect(16, 16, CARD.w - 32, CARD.h - 32);
      }
      sprig(x, CARD.w / 2, 34, .9, style === 'gold' ? C.gold : C.green);
      x.strokeStyle = 'rgba(0,0,0,.06)'; x.lineWidth = 1; x.strokeRect(.5, .5, CARD.w - 1, CARD.h - 1);
    });
    const front = sprite(scale, W, H, x => {
      x.beginPath(); x.moveTo(48, POCKET); x.lineTo(W / 2, POCKET + 62); x.lineTo(W - 48, POCKET); x.lineTo(W - 48, H - 12); x.lineTo(48, H - 12); x.closePath();
      x.fillStyle = C.env; x.fill();
      x.save(); x.clip(); grain(x, W, H, 3, .06); x.restore();
      x.strokeStyle = C.envEdge; x.lineWidth = 1.2;
      x.beginPath(); x.moveTo(48, POCKET); x.lineTo(W / 2, POCKET + 62); x.lineTo(W - 48, POCKET); x.stroke();
      x.beginPath(); x.moveTo(48, H - 12); x.lineTo(W / 2 - 40, POCKET + 74); x.moveTo(W - 48, H - 12); x.lineTo(W / 2 + 40, POCKET + 74); x.strokeStyle = 'rgba(205,190,158,.7)'; x.stroke();
    });
    return { back, card, front, scale };
  }

  /* ---------- the nib: a small gold fountain-pen point that rides the writing ---------- */
  function nib(x, px, py, tick) {
    const bob = Math.sin(tick * .55) * 1.6;
    x.save(); x.translate(px, py - 10 + bob); x.rotate(-0.62);
    x.fillStyle = 'rgba(30,58,43,.18)'; x.beginPath(); x.ellipse(3, 5, 9, 3, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = C.gold; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(-7, -12, -5, -30); x.lineTo(5, -30); x.quadraticCurveTo(7, -12, 0, 0); x.fill();
    x.fillStyle = C.goldLight; x.beginPath(); x.moveTo(0, -2); x.quadraticCurveTo(-3, -12, -2, -28); x.lineTo(0, -28); x.fill();
    x.strokeStyle = C.goldDeep; x.lineWidth = 1; x.beginPath(); x.moveTo(0, -1); x.lineTo(0, -16); x.stroke();
    x.fillStyle = C.goldDeep; x.beginPath(); x.arc(0, -17, 1.6, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#16291F'; x.fillRect(-5.5, -46, 11, 17);
    x.restore();
  }

  /* ---------- the top flap: k = -1 open (behind the card), +1 closed (over the pocket) ---------- */
  const FLAP_Y = POCKET - 40, FLAP_D = 132;
  function flap(x, k) {
    const tipY = FLAP_Y + FLAP_D * k;
    x.save();
    if (k > 0) { x.fillStyle = 'rgba(30,58,43,.10)'; x.beginPath(); x.moveTo(48, FLAP_Y + 2); x.lineTo(W / 2, tipY + 6); x.lineTo(W - 48, FLAP_Y + 2); x.closePath(); x.fill(); }
    x.beginPath(); x.moveTo(48, FLAP_Y); x.lineTo(W / 2, tipY); x.lineTo(W - 48, FLAP_Y); x.closePath();
    x.fillStyle = k > 0 ? '#F2EBDC' : C.envShade; x.fill();
    x.strokeStyle = C.envEdge; x.lineWidth = 1.2; x.stroke();
    x.restore();
  }
  function waxSeal(x, cx, cy, p) {               // p: 0 = just touching, 1 = pressed
    if (p <= 0) return;
    const sc = 1.7 - .7 * ease(p), a = Math.min(1, p * 2.2);
    x.save(); x.globalAlpha = a; x.translate(cx, cy); x.scale(sc, sc);
    x.fillStyle = 'rgba(30,58,43,.22)'; x.beginPath(); x.ellipse(1.5, 3, 25, 22, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = C.gold; x.beginPath();
    for (let i = 0; i <= 24; i++) { const a2 = i / 24 * Math.PI * 2, r = 23 + Math.sin(i * 2.7) * 1.6; x.lineTo(Math.cos(a2) * r, Math.sin(a2) * r); }
    x.closePath(); x.fill();
    x.fillStyle = C.goldDeep; x.beginPath(); x.arc(0, 0, 16, 0, Math.PI * 2); x.fill();
    x.strokeStyle = C.goldLight; x.lineWidth = 1; x.beginPath(); x.arc(0, 0, 13, 0, Math.PI * 2); x.stroke();
    sprig(x, 0, 0, .55, C.goldLight);
    x.restore();
  }

  /* ---------- draw: everything on screen at a tick ---------- */
  function draw(ctx, tick, env, s) {
    const { scale, sprites, style } = env;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.setTransform(scale, 0, 0, scale, 0, 0);
    // sealing: the card sinks back, the flap folds down, the wax is pressed. Typing again lifts the flap and the card.
    let rise, k = -1, press = 0;
    if (s.sealed >= 0) {
      const d = tick - s.sealed;
      rise = reduce ? 0 : 1 - ease(d / (RISE * .7));
      k = reduce ? 1 : -1 + 2 * ease((d - RISE * .55) / FLAP);
      press = reduce ? 1 : (d - RISE * .55 - FLAP) / STAMP;
    } else {
      rise = reduce ? (s.opened >= 0 ? 1 : 0) : (s.opened < 0 ? 0 : ease((tick - s.opened) / RISE));
      if (s.reopened >= 0 && !reduce) k = 1 - 2 * ease((tick - s.reopened) / FLAP);
    }
    const low = s.sealed >= 0 ? FLAP_Y + 6 : CARD.topIn;          // sealed: the card goes all the way in
    const top = Math.round((low + (CARD.topOut - low) * rise) * scale) / scale;
    ctx.drawImage(sprites.back, 0, 0, W, H);
    if (k <= 0) flap(ctx, k);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H - 12); ctx.clip();          // the card never shows below the envelope
    ctx.drawImage(sprites.card, CARD.x, top, CARD.w, CARD.h);

    ctx.save(); ctx.translate(0, top - CARD.topOut);
    const L = layout(ctx, s.chars);
    const ink = style === 'gold' ? C.goldDeep : C.green;
    if (!s.chars.length) {
      ctx.fillStyle = C.guide; for (let i = 0; i < 3; i++) ctx.fillRect(CARD.x + 70, 128 + i * 40, CARD.w - 140, 1);
      ctx.font = `300 20px "${FONT}", Georgia, serif`; ctx.fillStyle = C.hint; ctx.textAlign = 'center'; ctx.direction = 'rtl';
      ctx.fillText('הברכה שלכם תיכתב כאן', L.area.cx, 152);
    } else {
      ctx.textAlign = 'right'; ctx.direction = 'rtl'; ctx.textBaseline = 'alphabetic';
      let pen = null;
      for (const ln of L.lines) {
        const lw = ctx.measureText(ln.str).width, right = L.area.cx + lw / 2;
        // how far the pen has reached on this line, in letters (fractional for the letter being written)
        let reached = 0;
        for (let i = 0; i < ln.chars.length; i++) {
          const t = s.ticks[ln.start + i]; if (t === undefined) break;
          const f = reduce ? (tick >= t ? 1 : 0) : Math.min(1, Math.max(0, (tick - (t - TPC)) / TPC));
          reached = i + f; if (f < 1) break;
        }
        if (reached <= 0) continue;
        const k = Math.floor(reached), wk = ctx.measureText(ln.chars.slice(0, k).join('')).width;
        const wk1 = k < ln.chars.length ? ctx.measureText(ln.chars.slice(0, k + 1).join('')).width : wk;
        const front = right - (wk + (wk1 - wk) * (reached - k));
        // dry ink up to the pen
        ctx.save(); ctx.beginPath(); ctx.rect(front, ln.y - L.size * 1.3, right - front + 4, L.size * 1.9); ctx.clip();
        ctx.fillStyle = ink; ctx.fillText(ln.str, right, ln.y); ctx.restore();
        // wet ink: the last few letters still shine gold, in steps (no gradient fills)
        const lastT = s.ticks[ln.start + Math.max(0, Math.ceil(reached) - 1)] || 0;
        const wet = reduce ? 0 : 1 - Math.min(1, Math.max(0, (tick - lastT) / 36));   // the shine dries in about half a second
        if (wet > 0) for (let b = 0; b < 4; b++) {
          ctx.save(); ctx.beginPath(); ctx.rect(front + b * 9, ln.y - L.size * 1.3, 9, L.size * 1.9); ctx.clip();
          ctx.globalAlpha = (.55 - b * .13) * wet; ctx.fillStyle = C.goldLight; ctx.fillText(ln.str, right, ln.y); ctx.restore();
        }
        if (reached < ln.chars.length || ln === L.lines[L.lines.length - 1]) pen = { x: front, y: ln.y, writing: reached < ln.chars.length };
      }
      const last = s.ticks[s.ticks.length - 1] || 0;
      if (pen && !reduce && tick < last + 26) nib(ctx, pen.x, pen.y, tick);
    }
    ctx.restore(); ctx.restore();
    ctx.drawImage(sprites.front, 0, 0, W, H);
    if (k > 0) { ctx.save(); ctx.globalAlpha = Math.min(1, k * 2); ctx.fillStyle = C.env; ctx.fillRect(48, FLAP_Y, W - 96, H - 12 - FLAP_Y); ctx.restore(); ctx.drawImage(sprites.front, 0, 0, W, H); flap(ctx, k); waxSeal(ctx, W / 2, FLAP_Y + FLAP_D - 26, press); }
    if (s.sealed >= 0) return tick < s.sealed + RISE * .55 + FLAP + STAMP + 4;
    return s.opened >= 0 && tick < Math.max(s.opened + RISE, (s.ticks[s.ticks.length - 1] || 0) + 40, s.reopened + FLAP + 4);   // still moving?
  }

  /* ---------- host: owns time, the DOM and the log ---------- */
  function mount(box) {
    const field = document.getElementById(box.dataset.for);
    const cv = box.querySelector('canvas'), ctx = cv.getContext('2d');
    const log = []; const t0 = performance.now(); let lastTick = -1, raf = 0, style = box.dataset.style || 'classic', env = null;
    const now = () => Math.max(lastTick + 1, Math.floor((performance.now() - t0) / (1000 / 60)));
    function size() {
      const scale = Math.min(2, Math.max(1, (cv.clientWidth / W) * (window.devicePixelRatio || 1)));
      cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
      env = { scale, style, sprites: bake(scale, style) };
    }
    function frame() {
      raf = 0; const tick = Math.floor((performance.now() - t0) / (1000 / 60)); lastTick = tick;
      const moving = draw(ctx, tick, env, stateAt(log, tick));
      if (moving && box.dataset.visible !== '0' && !document.hidden) raf = requestAnimationFrame(frame);
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
    field.addEventListener('focus', () => { if (!log.length) { log.push({ t: now(), kind: 'open' }); kick(); } });
    field.addEventListener('input', () => { log.push({ t: now(), kind: 'text', text: field.value.slice(0, 200) }); kick(); });
    const cap = box.querySelector('figcaption'), capText = cap ? cap.textContent : '';
    document.addEventListener('bb:added', () => {
      if (box.hidden || !field.value.trim()) return;
      log.push({ t: now(), kind: 'seal' }); kick();
      if (cap) cap.textContent = 'הברכה נחתמה במעטפה ונוספה לסל';
    });
    field.addEventListener('input', () => { if (cap) cap.textContent = capText; });
    box.setStyle = st => { if (st === style) return; style = st; size(); kick(); };
    new ResizeObserver(() => { size(); kick(); }).observe(cv);
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { box.dataset.visible = e.isIntersecting ? '1' : '0'; if (e.isIntersecting) kick(); }).observe(box);
    document.addEventListener('visibilitychange', kick);
    if (document.fonts) document.fonts.load(`300 24px "${FONT}"`, 'שלום').then(kick, kick);
    size(); kick();
  }
  document.querySelectorAll('[data-cardpv]').forEach(mount);

  /* ready-made greetings: a click clears the card and the pen writes the chosen words from the start */
  document.querySelectorAll('[data-ideas-for]').forEach(wrap => {
    const field = document.getElementById(wrap.dataset.ideasFor); if (!field) return;
    const row = wrap.querySelector('.ideas__row'), chips = [...row.querySelectorAll('[data-idea]')];
    chips.forEach(b => b.addEventListener('click', () => {
      field.value = ''; field.dispatchEvent(new Event('input', { bubbles: true }));
      field.value = b.textContent.slice(0, 200); field.dispatchEvent(new Event('input', { bubbles: true }));
      chips.forEach(c => c.classList.toggle('is-on', c === b));
    }));
    field.addEventListener('input', e => { if (e.isTrusted) chips.forEach(c => c.classList.remove('is-on')); });
    /* on a product page, greetings for that product's occasions come first */
    const order = () => {
      const p = (window.BB_PRODUCTS || []).find(x => x.id === location.hash.slice(1)); if (!p) return;
      const occ = p.occ || [];
      chips.slice().sort((a, b) => (occ.includes(b.dataset.occ) ? 1 : 0) - (occ.includes(a.dataset.occ) ? 1 : 0)).forEach(c => row.append(c));
    };
    (window.BB_READY || Promise.resolve()).then(order); addEventListener('hashchange', order);
  });

  /* the build page: the card type changes the card (classic or gold-embossed), "no card" hides it */
  document.querySelectorAll('input[name="bcard"]').forEach(r => r.addEventListener('change', () => {
    const box = document.querySelector('[data-cardpv]'); if (!box) return;
    const none = r.value === 'none' && r.checked;
    box.hidden = none; const field = document.getElementById(box.dataset.for); if (field) field.closest('.field').hidden = none;
    if (!none && box.setStyle) box.setStyle(r.value === 'gold' ? 'gold' : 'classic');
  }));
})();
