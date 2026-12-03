/* Bloom & Box – behaviour for the DESIGN.md version. No libraries. */
(window.BB_READY || Promise.resolve()).then(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  let reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a11y-still');
  document.addEventListener('bb:a11y', e => { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || !!e.detail.still; });
  const nis = n => '₪' + n;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- header: line after scroll, mobile menu ---------- */
  const hdr = $('[data-hdr]');
  const onScroll = () => hdr && hdr.classList.toggle('is-scrolled', scrollY > 8);
  window.BB_HDR = hdr;
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const mBtn = $('[data-menu-btn]'), menu = $('[data-menu]');
  const behind = () => [$('main'), $('footer')].filter(Boolean);
  if (mBtn && menu) mBtn.addEventListener('click', () => {
    const open = mBtn.getAttribute('aria-expanded') !== 'true';
    mBtn.setAttribute('aria-expanded', open); menu.hidden = !open;
    mBtn.setAttribute('aria-label', open ? 'סגירת התפריט' : 'פתיחת התפריט');
    behind().forEach(el => { el.inert = open; });
    if (open) { const first = menu.querySelector('a'); if (first) first.focus(); }
    document.body.style.overflow = open ? 'hidden' : '';
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && menu && !menu.hidden) { mBtn.click(); mBtn.focus(); } });

  /* ---------- reveal & unfold (section 8) ---------- */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px', threshold: 0.01 }) : null;
  const watch = el => io ? io.observe(el) : el.classList.add('is-in');
  $$('[data-reveal],[data-unfold]').forEach(watch);

  /* ---------- cart: what was picked, kept in this browser only (prices are worked out again on the server) ---------- */
  const CART = 'bb-cart';
  const readCart = () => { try { const c = JSON.parse(localStorage.getItem(CART) || '[]'); return Array.isArray(c) ? c : []; } catch (e) { return []; } };
  const writeCart = c => { try { localStorage.setItem(CART, JSON.stringify(c)); localStorage.removeItem('bb4-cart'); } catch (e) {} };
  let count = readCart().reduce((t, i) => t + (+i.qty || 0), 0);
  const cartEl = $('[data-cart]'), cartN = $('[data-cart-count]');
  const paint = () => { if (cartN) cartN.textContent = count; if (cartEl) cartEl.setAttribute('aria-label', `סל הקניות: ${count} פריטים`); };
  paint();
  window.BB_CART = { read: readCart, write: c => { writeCart(c); count = c.reduce((t, i) => t + (+i.qty || 0), 0); paint(); } };
  const toast = $('[data-toast]'); let tt;
  const say = msg => { if (!toast) return; toast.textContent = msg; toast.hidden = false; requestAnimationFrame(() => toast.classList.add('is-on'));
    clearTimeout(tt); tt = setTimeout(() => { toast.classList.remove('is-on'); setTimeout(() => toast.hidden = true, 320); }, 2400); };

  /* a petal flies from the button to the cart in 500ms */
  const PETAL = '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M12 2c5 4 7 9 4 15-1.5 3-6.5 3-8 0C5 11 7 6 12 2Z" fill="#D4AF37"/><path d="M12 6v12" stroke="#8A6E14" stroke-width="1.2" fill="none"/></svg>';
  function fly(from) {
    if (reduce || !from || !cartEl) return Promise.resolve();
    const a = from.getBoundingClientRect(), b = cartEl.getBoundingClientRect();
    const el = document.createElement('div'); el.className = 'petal-fly'; el.innerHTML = PETAL; document.body.append(el);
    const x0 = a.left + a.width / 2 - 20, y0 = a.top + a.height / 2 - 20, x1 = b.left + b.width / 2 - 20, y1 = b.top + b.height / 2 - 20;
    const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 80;
    const anim = el.animate([
      { transform: `translate(${x0}px,${y0}px) rotate(0) scale(1)`, opacity: 1 },
      { transform: `translate(${mx}px,${my}px) rotate(-15deg) scale(1.25)`, opacity: 1, offset: .5 },
      { transform: `translate(${x1}px,${y1}px) rotate(-30deg) scale(.45)`, opacity: .7 }
    ], { duration: 650, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    return anim.finished.then(() => el.remove(), () => el.remove());
  }
  function add(n, from, label, item) {
    if (item) {
      const c = readCart();
      /* the same product, size and greeting just adds to the quantity */
      const same = c.find(x => x.type === 'product' && item.type === 'product' && x.id === item.id && x.size === item.size && (x.card || '') === (item.card || ''));
      if (same) same.qty = Math.min(9, same.qty + item.qty); else c.push(item);
      writeCart(c.slice(0, 20));
    }
    fly(from).then(() => {
      count = readCart().reduce((t, i) => t + (+i.qty || 0), 0); paint();
      if (cartN && !reduce) { cartN.classList.remove('is-bump'); void cartN.offsetWidth; cartN.classList.add('is-bump'); }
    });
    say(`${label} נוסף לסל`);
    document.dispatchEvent(new CustomEvent('bb:added', { detail: { label } }));   // the card's envelope seals itself
  }
  function done(btn, text) {
    btn.classList.add('is-done');
    const old = btn.dataset.label || btn.textContent;
    if (text) { btn.dataset.label = old; btn.textContent = text; }
    setTimeout(() => { btn.classList.remove('is-done'); if (text) btn.textContent = old; }, 1600);
  }
  /* ---------- the cart drawer: what is in the cart, and a way to finish the (sample) order ---------- */
  const drawer = $('[data-drawer]');
  if (drawer && cartEl) {
    let opener = null;
    const openDrawer = e => {
      e.preventDefault(); opener = document.activeElement;
      const c = $('[data-drawer-count]', drawer), go = $('[data-drawer-go]', drawer);
      c.textContent = count ? (count === 1 ? 'מתנה אחת בסל.' : `${count} מתנות בסל.`) : 'הסל עוד ריק.';
      go.hidden = !count;
      if (typeof drawer.showModal === 'function') drawer.showModal(); else drawer.setAttribute('open', '');
    };
    const close = () => { if (!drawer.open) return; drawer.classList.add('is-closing');
      setTimeout(() => { drawer.classList.remove('is-closing'); drawer.close ? drawer.close() : drawer.removeAttribute('open'); if (opener && opener.focus) opener.focus(); }, reduce ? 0 : 220); };
    cartEl.addEventListener('click', openDrawer);
    $$('[data-drawer-close]', drawer).forEach(b => b.addEventListener('click', close));
    drawer.addEventListener('click', e => { if (e.target === drawer) close(); });
    drawer.addEventListener('cancel', e => { e.preventDefault(); close(); });
  }
  const PRODUCTS = window.BB_PRODUCTS || [];
  $$('[data-quick-add]').forEach(b => b.addEventListener('click', () => {
    const card = b.closest('.pcard'); const name = card ? $('.pcard__name', card).textContent : 'המוצר';
    done(b); add(1, b, name, { type: 'product', id: b.dataset.quickAdd, size: null, qty: 1, name, price: card ? +card.dataset.price : 0 });
  }));

  /* ---------- catalog: type + occasion filters, sort, #hash ---------- */
  const grid = $('[data-grid]');
  if (grid) {
    let cat = 'all', occ = 'any';
    const cards = $$('.pcard', grid), empty = $('[data-empty]');
    const order = cards.slice();
    const apply = () => {
      let n = 0;
      cards.forEach(c => {
        const ok = (cat === 'all' || c.dataset.cat === cat) && (occ === 'any' || c.dataset.occ.split(' ').includes(occ));
        c.hidden = !ok; if (ok) { n++; c.classList.add('is-in'); }
      });
      empty.hidden = n > 0;
      $$('[data-filter]').forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === cat));
      $$('[data-occ-filter]').forEach(b => b.setAttribute('aria-pressed', b.dataset.occFilter === occ));
    };
    $$('[data-filter]').forEach(b => b.addEventListener('click', () => { cat = b.dataset.filter; apply(); }));
    $$('[data-occ-filter]').forEach(b => b.addEventListener('click', () => { occ = b.dataset.occFilter; apply(); }));
    $('[data-sort]').addEventListener('change', e => {
      const v = e.target.value;
      const list = v === 'pop' ? order : order.slice().sort((a, b) => (v === 'low' ? 1 : -1) * (a.dataset.price - b.dataset.price));
      list.forEach(c => grid.append(c));
    });
    const fromHash = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      if (['bouquets', 'boxes', 'plants'].includes(h)) { cat = h; occ = 'any'; }
      else if (['valentine', 'birth', 'birthday', 'thanks', 'sympathy'].includes(h)) { occ = h; cat = 'all'; }
      apply();
    };
    addEventListener('hashchange', fromHash); fromHash();
  }

  /* ---------- product page: #id picks the product ---------- */
  const pdp = $('[data-pdp]');
  if (pdp && PRODUCTS.length) {
    let p, size = 0, qty = 1;
    const img = $('[data-img]'), badge = $('[data-badge]'), sizesWrap = $('[data-sizes-wrap]'), sizes = $('[data-sizes]');
    const CAT = { bouquets: 'זרים', boxes: 'מארזים', plants: 'עציצים' };
    const price = () => p.sizes ? p.sizes[size][1] : p.price;
    const paintPrice = () => { const t = nis(price() * qty); $('[data-price]').textContent = t; $('[data-sticky-price]').textContent = t; };
    const load = () => {
      p = PRODUCTS.find(x => x.id === location.hash.slice(1)) || PRODUCTS.find(x => x.id === 'hatbox') || PRODUCTS[0];
      size = p.sizes ? (p.size_default || 0) : 0; qty = 1; $('[data-qty-out]').textContent = 1;
      document.title = `${p.name} | Bloom & Box`;
      $('[data-name]').textContent = p.name; $('[data-body]').textContent = p.body; $('[data-crumb]').textContent = CAT[p.cat] || '';
      img.src = window.BB_IMG ? window.BB_IMG(p) : `img/p/${p.id}.webp`; img.alt = p.alt;
      badge.hidden = !p.badge; if (p.badge) badge.textContent = p.badge;
      $('[data-spec]').innerHTML = (p.spec || []).map(([a, b]) => `<li><span>${esc(a)}</span><span>${esc(b)}</span></li>`).join('');
      if (p.sizes && p.sizes.length > 1) {
        sizesWrap.hidden = false;
        sizes.innerHTML = p.sizes.map(([n, pr], i) => `<label class="opt"><input type="radio" name="size" value="${i}" ${i === size ? 'checked' : ''}><span>${esc(n)} <b class="price-sm">${nis(+pr)}</b></span></label>`).join('');
      } else sizesWrap.hidden = true;
      paintPrice();
    };
    sizes.addEventListener('change', e => { size = +e.target.value; paintPrice(); });
    $$('[data-qty]').forEach(b => b.addEventListener('click', () => { qty = Math.max(1, Math.min(9, qty + +b.dataset.qty)); $('[data-qty-out]').textContent = qty; paintPrice(); }));
    const t = $('[data-card-text]'), tc = $('[data-card-count]'); t.addEventListener('input', () => tc.textContent = t.value.length);
    const onAdd = b => () => { done(b, 'נוסף לסל ✓'.replace(' ✓', '')); add(qty, b, p.name, { type: 'product', id: p.id, size: p.sizes && p.sizes.length > 1 ? size : null, sizeName: p.sizes && p.sizes.length > 1 ? p.sizes[size][0] : '', qty, name: p.name, price: price(), card: t.value.trim().slice(0, 200) }); };
    const a1 = $('[data-add]'), a2 = $('[data-add-sticky]');
    a1.addEventListener('click', onAdd(a1)); a2.addEventListener('click', onAdd(a2));
    addEventListener('hashchange', () => { load(); scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });
    load();
    /* sticky add-to-cart on phones once the main button scrolls away */
    const sticky = $('[data-sticky]');
    const buy = $('[data-buy]');
    const stick = () => sticky.classList.toggle('is-on', buy.getBoundingClientRect().bottom < 72);
    addEventListener('scroll', stick, { passive: true }); stick();
  }

  /* ---------- build a gift box ---------- */
  const G = window.BB_GIFT, svg = $('[data-gb]');
  if (G && svg) {
    const NS = 'http://www.w3.org/2000/svg';
    const mk = (tag, attrs, parent) => { const el = document.createElementNS(NS, tag); for (const k in attrs) el.setAttribute(k, attrs[k]); parent && parent.append(el); return el; };
    const gBox = $('[data-gb-box]', svg), gFront = $('[data-gb-front]', svg), gFl = $('[data-gb-flowers]', svg), gIt = $('[data-gb-items]', svg), gCard = $('[data-gb-card]', svg);
    const state = { size: 'm', color: G.colors[0][0], flower: 'red', extras: [], card: 'classic' };
    const SIZE = { s: 220, m: 270, l: 320 };
    const MIX = ['#E8A3A8', '#f6efe6', '#e7b25c', '#b8142b', '#f4b6c2'];
    const darker = c => c.toUpperCase() === '#FFFDF9' ? '#E2D8C8' : c;
    const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = c => Math.max(0, Math.min(255, Math.round(c * k))); return '#' + [n >> 16, n >> 8 & 255, n & 255].map(f).map(v => v.toString(16).padStart(2, '0')).join(''); };
    function drawBox() {
      /* back: the lid leaning behind and the inside wall; front: the panel with its ribbon (drawn over the contents) */
      gBox.innerHTML = ''; gFront.innerHTML = '';
      const w = SIZE[state.size], x = 200 - w / 2, h = w * .5, y = 318 - h;
      mk('ellipse', { cx: 200, cy: 324, rx: w * .55, ry: 10, fill: 'rgba(31,58,46,.08)' }, gBox);
      mk('rect', { x: x + w * .08, y: y - 70, width: w * .84, height: 30, rx: 5, fill: shade(state.color, .9), stroke: 'rgba(31,58,46,.18)', 'stroke-width': 1.5, transform: `rotate(-7 ${x + w * .5} ${y - 55})` }, gBox);
      mk('rect', { x: x + 6, y: y - 18, width: w - 12, height: 30, rx: 4, fill: shade(state.color, .78) }, gBox);
      mk('rect', { x, y, width: w, height: h, rx: 6, fill: state.color, stroke: 'rgba(31,58,46,.2)', 'stroke-width': 1.5 }, gFront);
      mk('rect', { x: 193, y, width: 14, height: h, fill: state.color.toUpperCase() === '#E8A3A8' ? '#B5545F' : '#E8A3A8' }, gFront);
      gBox.dataset.top = y;
    }
    function itemNode(kind, color) {
      const g = mk('g', { class: 'gb__i is-new' });
      let inner;
      if (kind === 'rose') { inner = mk('use', { href: '#g-rose', x: -20, y: -20, width: 40, height: 40, style: `color:${color}` }, g); }
      else if (kind === 'peony') { inner = mk('use', { href: '#g-peony', x: -24, y: -24, width: 48, height: 48, style: `color:${color}` }, g); }
      else {
        const k = { pralines: ['#5a3a28', 'rect'], bar: ['#6b4430', 'bar'], macarons: ['#E8A3A8', 'mac'], 'red-wine': ['#6b1626', 'bottle'], 'white-wine': ['#d9c27a', 'bottle'], candle: ['#f3e7d3', 'candle'], honey: ['#e3a83c', 'jar'] }[kind];
        inner = mk('g', {}, g);
        if (k[1] === 'bottle') { mk('rect', { x: -9, y: -46, width: 18, height: 62, rx: 7, fill: k[0] }, inner); mk('rect', { x: -4, y: -62, width: 8, height: 18, rx: 2, fill: k[0] }, inner); mk('rect', { x: -9, y: -24, width: 18, height: 18, fill: '#FAF6EF' }, inner); }
        else if (k[1] === 'bar') { mk('rect', { x: -22, y: -12, width: 44, height: 26, rx: 3, fill: k[0] }, inner); mk('path', { d: 'M-22 0h44M-8-12v26M8-12v26', stroke: 'rgba(255,255,255,.25)', 'stroke-width': 1.5 }, inner); }
        else if (k[1] === 'mac') { [-12, 0, 12].forEach((dx, i) => mk('ellipse', { cx: dx, cy: 0, rx: 11, ry: 7, fill: ['#E8A3A8', '#b9d39c', '#f0d48a'][i], stroke: 'rgba(31,58,46,.15)' }, inner)); }
        else if (k[1] === 'candle') { mk('rect', { x: -14, y: -18, width: 28, height: 34, rx: 4, fill: k[0], stroke: '#E2D8C8' }, inner); mk('path', { d: 'M0-18v-6', stroke: '#1F3A2E', 'stroke-width': 1.5 }, inner); }
        else if (k[1] === 'jar') { mk('rect', { x: -13, y: -14, width: 26, height: 30, rx: 6, fill: k[0] }, inner); mk('rect', { x: -14, y: -20, width: 28, height: 8, rx: 2, fill: '#1F3A2E' }, inner); }
        else { mk('rect', { x: -18, y: -14, width: 36, height: 28, rx: 4, fill: k[0] }, inner); [-8, 8].forEach(dx => [-5, 5].forEach(dy => mk('circle', { cx: dx, cy: dy, r: 4, fill: '#8a5a3c' }, inner))); }
      }
      return g;
    }
    function place(group, list) {
      /* keep nodes that still exist, add new ones with a short pop-in */
      const keep = new Map($$('.gb__i', group).map(n => [n.dataset.key, n]));
      const used = new Set();
      list.forEach(it => {
        let n = keep.get(it.key);
        if (!n) { n = itemNode(it.kind, it.color); n.dataset.key = it.key; group.append(n); requestAnimationFrame(() => requestAnimationFrame(() => n.classList.remove('is-new'))); }
        n.style.setProperty('--x', it.x + 'px'); n.style.setProperty('--y', it.y + 'px');
        used.add(it.key);
      });
      keep.forEach((n, k) => { if (!used.has(k)) n.remove(); });
    }
    function draw() {
      drawBox();
      const w = SIZE[state.size], top = +gBox.dataset.top;
      const f = G.flowers.find(x => x[0] === state.flower);
      const nF = state.flower === 'none' ? 0 : { s: 5, m: 7, l: 9 }[state.size];
      const fl = [];
      for (let i = 0; i < nF; i++) {
        const t = nF === 1 ? .5 : i / (nF - 1);
        const x = 200 - w * .4 + t * w * .8, y = top - 20 - Math.sin(t * Math.PI) * 22 - (i % 2) * 12;
        fl.push({ key: `${state.flower}-${i}`, kind: state.flower === 'peony' ? 'peony' : 'rose', color: f[3] === 'mix' ? MIX[i % MIX.length] : f[3], x, y });
      }
      place(gFl, fl);
      const n = state.extras.length;
      const LIFT = { 'red-wine': 0, 'white-wine': 0, bar: -6, pralines: -4, macarons: -2, candle: -6, honey: -6 };
      const it = state.extras.map((k, i) => ({ key: k, kind: k, x: 200 - (n - 1) * 25 + i * 50, y: top + LIFT[k] }));
      place(gIt, it);
      gCard.innerHTML = '';
      if (state.card !== 'none') {
        const g = mk('g', { transform: `translate(${200 + w / 2 - 44} ${top + 20}) rotate(-6)` }, gCard);
        mk('rect', { x: 0, y: 0, width: 54, height: 38, rx: 3, fill: '#FFFDF9', stroke: state.card === 'gold' ? '#C9A25B' : '#E2D8C8', 'stroke-width': 1.5 }, g);
        mk('path', { d: 'M10 14h30M10 22h22', stroke: '#4F6358', 'stroke-width': 1.2 }, g);
      }
    }
    function total() {
      const s = G.sizes.find(x => x[0] === state.size);
      const f = G.flowers.find(x => x[0] === state.flower);
      const si = { s: 0, m: 1, l: 2 }[state.size];
      let t = s[3] + f[2][si];
      state.extras.forEach(k => t += G.extras.find(x => x[0] === k)[2]);
      t += G.cards.find(x => x[0] === state.card)[2];
      return { t, slots: s[4] };
    }
    function update() {
      const { t, slots } = total();
      const used = state.extras.length;
      $('[data-items]').textContent = used + (state.flower === 'none' ? 0 : 1);
      $('[data-total]').textContent = nis(t); $('[data-sticky-total]').textContent = nis(t);
      $('[data-slots-hint]').textContent = `נשאר מקום ל-${slots - used} מתוך ${slots} פריטים בקופסה.`;
      $$('input[name=bextra]').forEach(i => { const off = !i.checked && used >= slots; i.disabled = off; i.closest('.opt').classList.toggle('is-off', off); });
      const ready = state.flower !== 'none' || used > 0;
      $('[data-sum-note]').textContent = ready ? '' : 'בחרו פרחים או לפחות פריט אחד.';
      $$('[data-build-add],[data-build-add-sticky]').forEach(b => b.disabled = !ready);
      /* flower prices follow the box size */
      const si = { s: 0, m: 1, l: 2 }[state.size];
      $$('input[name=bflower]').forEach(i => { const b = $('[data-fprice]', i.closest('.opt')); if (b) b.textContent = nis(G.flowers.find(x => x[0] === i.value)[2][si]); });
      draw();
    }
    $$('input[name=bsize]').forEach(i => i.addEventListener('change', () => {
      state.size = i.value;
      const max = +i.dataset.slots;
      while (state.extras.length > max) { const k = state.extras.pop(); $(`input[name=bextra][value="${k}"]`).checked = false; }
      update();
    }));
    $$('input[name=bcolor]').forEach(i => i.addEventListener('change', () => { state.color = i.value; update(); }));
    $$('input[name=bflower]').forEach(i => i.addEventListener('change', () => { state.flower = i.value; update(); }));
    $$('input[name=bextra]').forEach(i => i.addEventListener('change', () => { state.extras = $$('input[name=bextra]:checked').map(x => x.value); update(); }));
    $$('input[name=bcard]').forEach(i => i.addEventListener('change', () => { state.card = i.value; update(); }));
    const bc = $('[data-card]'), bcc = $('[data-card-count]'); bc.addEventListener('input', () => bcc.textContent = bc.value.length);
    /* adding to the cart closes the box: the lid comes down, a gold ribbon wraps it and ties a bow, then the gift flies to the cart */
    let tying = false;
    function tie() {
      if (reduce) return Promise.resolve();
      const NSs = 'http://www.w3.org/2000/svg';
      const w = SIZE[state.size], x = 200 - w / 2, h = w * .5, y = 318 - h;
      const leaning = gBox.children[1], parts = [gFl, gIt, leaning].filter(Boolean);
      const g = mk('g', { class: 'gb-tie' }, svg);
      const lid = mk('g', {}, g);
      mk('rect', { x: x - 7, y: y - 20, width: w + 14, height: 26, rx: 5, fill: shade(state.color, .94), stroke: 'rgba(31,58,46,.22)', 'stroke-width': 1.5 }, lid);
      const band = mk('g', {}, g);
      mk('rect', { x: 192, y: y - 20, width: 16, height: h + 20, fill: '#D4AF37' }, band);
      mk('rect', { x: 192, y: y - 20, width: 4, height: h + 20, fill: '#E9CF73' }, band);
      const hband = mk('g', {}, g);
      mk('rect', { x: x, y: y + h * .42, width: w, height: 12, fill: '#D4AF37' }, hband);
      const bow = mk('g', {}, g);
      const B = (d, f) => mk('path', { d, fill: f, stroke: '#8A6E14', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }, bow);
      B(`M200 ${y - 20} C 170 ${y - 62}, 146 ${y - 30}, 162 ${y - 18} C 172 ${y - 10}, 190 ${y - 16}, 200 ${y - 20} Z`, '#D4AF37');
      B(`M200 ${y - 20} C 230 ${y - 62}, 254 ${y - 30}, 238 ${y - 18} C 228 ${y - 10}, 210 ${y - 16}, 200 ${y - 20} Z`, '#D4AF37');
      B(`M196 ${y - 18} L 180 ${y + 22} L 190 ${y + 16} L 196 ${y + 26} Z`, '#B8941F');
      B(`M204 ${y - 18} L 220 ${y + 22} L 210 ${y + 16} L 204 ${y + 26} Z`, '#B8941F');
      mk('ellipse', { cx: 200, cy: y - 20, rx: 9, ry: 8, fill: '#E9CF73', stroke: '#8A6E14', 'stroke-width': 1.2 }, bow);
      [lid, band, hband, bow].forEach(n => { n.style.transformBox = 'fill-box'; });
      lid.style.transformOrigin = '50% 100%'; band.style.transformOrigin = '50% 0%'; hband.style.transformOrigin = '50% 50%'; bow.style.transformOrigin = '50% 60%';
      const O = { fill: 'both', easing: 'cubic-bezier(0.23, 1, 0.32, 1)' };
      parts.forEach(p => p.animate([{ opacity: 1 }, { opacity: 0 }], { ...O, duration: 260 }));
      lid.animate([{ transform: `translate(${w * .04}px, -58px) rotate(-7deg)`, opacity: 0 }, { transform: 'none', opacity: 1, offset: .35 }, { transform: 'none', opacity: 1 }], { ...O, duration: 520 });
      band.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { ...O, duration: 300, delay: 480 });
      hband.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { ...O, duration: 300, delay: 640 });
      const last = bow.animate([{ transform: 'scale(0) rotate(-20deg)' }, { transform: 'scale(1) rotate(0deg)' }],
        { fill: 'both', duration: 420, delay: 860, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });
      return last.finished.then(() => {
        // hold the tied box a moment, then open it again for the next gift
        setTimeout(() => {
          g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards', easing: 'ease' }).finished.then(() => g.remove());
          parts.forEach(p => p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, fill: 'forwards' }).finished.then(a => { p.getAnimations().forEach(x => x.cancel()); }));
          tying = false;
        }, 1500);
      });
    }
    $$('[data-build-add],[data-build-add-sticky]').forEach(b => b.addEventListener('click', () => {
      if (tying) return; tying = true; done(b);
      tie().then(() => add(1, svg, 'המארז שהרכבתם', { type: 'build', size: state.size, color: state.color, flower: state.flower, extras: state.extras.slice(), cardType: state.card, card: state.card === 'none' ? '' : $('[data-card]').value.trim().slice(0, 200), qty: 1, name: 'מארז שהרכבתם', price: total().t,
        detail: [`קופסה ${G.sizes.find(x => x[0] === state.size)[1]}`, G.colors.find(x => x[0] === state.color)[1], G.flowers.find(x => x[0] === state.flower)[1], ...state.extras.map(k => G.extras.find(x => x[0] === k)[1])].join(' · ') }));
      if (reduce) tying = false;
    }));
    const sticky = $('[data-sticky]');
    const main = $('[data-build-add]');
    const stick = () => { const r = main.getBoundingClientRect(); sticky.classList.toggle('is-on', r.bottom < 72 || r.top > innerHeight); };
    addEventListener('scroll', stick, { passive: true }); addEventListener('resize', stick); stick();
    update();
  }

  /* ---------- contact form ---------- */
  const form = $('[data-form]');
  /* an error clears as soon as the field is fixed */
  if (form) $$('[required]', form).forEach(f => f.addEventListener('input', () => {
    if (f.getAttribute('aria-invalid') !== 'true') return;
    const ok = f.value.trim() && (f.type !== 'email' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.value));
    if (ok) { f.setAttribute('aria-invalid', 'false'); const err = f.parentElement.querySelector('.err'); if (err) err.hidden = true; }
  }));
  if (form) form.addEventListener('submit', e => {
    e.preventDefault();
    let first = null;
    $$('[required]', form).forEach(f => {
      const bad = !f.value.trim() || (f.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.value));
      const err = f.parentElement.querySelector('.err'); if (err) err.hidden = !bad;
      f.setAttribute('aria-invalid', bad); if (bad && !first) first = f;
    });
    if (first) { first.focus(); return; }
    $('[data-form-status]').textContent = 'תודה! ההודעה התקבלה, נחזור אליכם עוד היום. (באתר הניסיון הזה ההודעה לא נשלחת באמת.)';
    form.reset();
  });
});

/* ===================== cinematic layer: every effect plays while the section passes, no extra scrolling ===================== */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  let reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a11y-still');
  document.addEventListener('bb:a11y', e => { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || !!e.detail.still; });
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  /* inside a frame that grows to fit the page the window never scrolls: show everything at its final state */
  const tallFrame = innerHeight > 1400 || (screen.height && innerHeight > screen.height * 1.3);
  const live = !reduce && !tallFrame;
  let vh = innerHeight;
  /* 0 when the top of the element enters at the bottom of the screen, 1 when its bottom leaves at the top */
  const pass = el => { const r = el.getBoundingClientRect(); return clamp((vh - r.top) / (vh + r.height)); };

  const hero = $('[data-hero]'), hdr = $('[data-hdr]');
  const sig = $('[data-sig]'), stmt = $('[data-stmt]'), b3 = $('[data-build3]');
  const words = stmt ? $$('.sw', stmt) : [];
  ['בשוק', 'ביד', 'בעט,', 'היום.'].forEach(k => words.filter(w => w.textContent === k).forEach(w => w.classList.add('hl')));
  if (!live) words.forEach(w => w.classList.add('on'));
  const stepsWrap = $('[data-steps]'), steps = stepsWrap ? $$('.step', stepsWrap) : [];
  if (stepsWrap && live) stepsWrap.classList.add('is-live');

  let ticking = false;
  function frame() {
    ticking = false;
    if (hero) {
      const r = hero.getBoundingClientRect();
      if (live) hero.style.setProperty('--hp', clamp(-r.top / (r.height * .9)).toFixed(4));
      if (hdr) hdr.classList.toggle('is-solid', r.bottom < 80);
    }
    if (!live) return;
    if (sig) sig.style.setProperty('--sp', clamp(pass(sig) * 2.4).toFixed(4));
    if (stmt) { const p = clamp((pass(stmt) - .18) / .42); const lit = Math.round(p * words.length); words.forEach((w, i) => w.classList.toggle('on', i < lit)); }
    if (b3) b3.style.setProperty('--bp', pass(b3).toFixed(4));
    if (steps.length) {
      let best = 0, bd = 1e9;
      steps.forEach((s, i) => { const r = s.getBoundingClientRect(); const d = Math.abs(r.top + r.height / 2 - vh * .5); if (d < bd) { bd = d; best = i; } });
      steps.forEach((s, i) => s.classList.toggle('on', i === best));
    }
  }
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', () => { vh = innerHeight; req(); });
  frame();

  /* collection: swipe, or the arrow buttons; the counter follows */
  const view = $('.coll__view'), track = $('[data-htrack]'), count = $('[data-hcount]'), bar = $('[data-hbar]');
  if (view && track) {
    const n = track.children.length - 1;
    const prev = $('[data-hprev]'), next = $('[data-hnext]');
    const step = () => (track.children[0].getBoundingClientRect().width + 20) * (innerWidth >= 960 ? 2 : 1);
    const upd = () => {
      const max = view.scrollWidth - view.clientWidth, x = Math.abs(view.scrollLeft), p = max ? x / max : 0;
      if (count) count.textContent = String(Math.min(n, Math.round(p * (n - 1)) + 1)).padStart(2, '0');
      if (bar) bar.parentElement.style.setProperty('--cp', Math.max(.08, p));
      if (prev) prev.disabled = x < 4; if (next) next.disabled = x > max - 4;
    };
    /* RTL: the track continues to the left, so "next" scrolls toward negative x */
    if (next) next.addEventListener('click', () => view.scrollBy({ left: -step(), behavior: reduce ? 'auto' : 'smooth' }));
    if (prev) prev.addEventListener('click', () => view.scrollBy({ left: step(), behavior: reduce ? 'auto' : 'smooth' }));
    view.addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); upd();
  }

  /* occasion cards tilt slightly toward the pointer */
  if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) $$('[data-tilt]').forEach(c => {
    c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      c.style.setProperty('--ry', (x * -10).toFixed(2) + 'deg'); c.style.setProperty('--rx', (y * 8).toFixed(2) + 'deg'); });
    c.addEventListener('pointerleave', () => { c.style.setProperty('--ry', '0deg'); c.style.setProperty('--rx', '0deg'); });
  });

  /* hero photographs: one every 6.5 seconds, a slow fade between them; paused off screen, in a hidden tab, or by the button */
  const slides = $$('[data-slide]');
  if (slides.length > 1) {
    let cur = 0, timer = 0, userPaused = false, visible = true;
    const btn = $('[data-slides-toggle]');
    const show = i => { slides[cur].classList.remove('on'); cur = (i + slides.length) % slides.length; slides[cur].classList.add('on'); };
    const run = () => { clearInterval(timer); if (!userPaused && visible && !document.hidden && !document.documentElement.classList.contains('a11y-still')) timer = setInterval(() => show(cur + 1), 6500); };
    if (btn) btn.addEventListener('click', () => {
      userPaused = !userPaused;
      btn.setAttribute('aria-pressed', userPaused); btn.setAttribute('aria-label', userPaused ? 'הפעלת החלפת התמונות' : 'עצירת החלפת התמונות');
      run();
    });
    document.addEventListener('visibilitychange', run);
    document.addEventListener('bb:a11y', e => { if (e.detail.still) { clearInterval(timer); timer = 0; } else run(); });
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }).observe(slides[0].parentElement);
    run();
  }

  /* videos: a pause button on each; both play only while on screen */
  $$('[data-vid-toggle]').forEach(btn => {
    const v = btn.parentElement.querySelector('video');
    if (!v) return;
    btn.addEventListener('click', () => {
      const paused = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', paused); btn.setAttribute('aria-label', paused ? 'הפעלת הסרטון' : 'עצירת הסרטון');
      v.dataset.user = paused ? 'off' : 'on';
      paused ? v.pause() : v.play().catch(() => {});
    });
  });
  const hv = $('[data-hero-video]');
  if (hv && reduce) { hv.removeAttribute('autoplay'); hv.pause(); const b = hv.closest('.hero3__stick').querySelector('[data-vid-toggle]'); if (b) { b.setAttribute('aria-pressed', 'true'); b.setAttribute('aria-label', 'הפעלת הסרטון'); } }
  if ('IntersectionObserver' in window) {
    const vio = new IntersectionObserver(es => es.forEach(e => {
      const v = e.target; if (v.dataset.user === 'off' || reduce) return;
      e.isIntersecting ? v.play().catch(() => {}) : v.pause();
    }), { threshold: .25 });
    $$('video[data-autoplay], [data-hero-video]').forEach(v => vio.observe(v));
    document.addEventListener('bb:a11y', e => { if (e.detail.still) $$('video').forEach(v => v.pause()); });
  }
})();
