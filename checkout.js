/* Bloom & Box – checkout. Shows the cart, collects the details and sends the order to the server,
   which works out the prices itself. */
(window.BB_READY || Promise.resolve()).then(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = $('[data-checkout]'); if (!root) return;
  const C = window.BB_SUPABASE;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nis = n => '₪' + n;
  const FEE = 35, FREE_FROM = 500, BONUS_FROM = 350, HAND = 10;
  const cart = () => (window.BB_CART ? window.BB_CART.read() : []);
  const save = c => window.BB_CART && window.BB_CART.write(c);
  const byId = Object.fromEntries((window.BB_PRODUCTS || []).map(p => [p.id, p]));
  const imgOf = id => (window.BB_IMG && byId[id] ? window.BB_IMG(byId[id]) : `img/p/${id}.webp`);

  /* bring the price and name of each product up to date with the shop */
  const fresh = it => {
    if (it.type !== 'product') return it;
    const p = byId[it.id]; if (!p) return Object.assign({}, it, { gone: !!window.BB_PRODUCTS });
    const sizes = p.sizes || [[ 'רגיל', p.price ]];
    const si = it.size == null ? (p.size_default || 0) : Math.min(it.size, sizes.length - 1);
    return Object.assign({}, it, { name: p.name, price: sizes[si][1], sizeName: sizes.length > 1 ? sizes[si][0] : '' });
  };

  const items = $('[data-co-items]'), form = $('[data-co-form]');
  const method = () => (form.querySelector('input[name=method]:checked') || {}).value || 'delivery';

  function render() {
    const c = cart().map(fresh);
    const empty = !c.length;
    $('[data-co-empty]').hidden = !empty; $('[data-co-cart]').hidden = empty; form.hidden = empty;
    items.innerHTML = c.map((it, i) => `
      <li class="co__item${it.gone ? ' is-gone' : ''}">
        ${it.type === 'product' ? `<img src="${esc(imgOf(it.id))}" alt="" width="72" height="72">` : '<span class="co__boxic" aria-hidden="true"></span>'}
        <div class="co__txt">
          <p class="co__name">${esc(it.name)}${it.sizeName ? ` <span class="co__size">· ${esc(it.sizeName)}</span>` : ''}</p>
          ${it.detail ? `<p class="co__detail">${esc(it.detail)}</p>` : ''}
          ${it.card ? `<p class="co__detail">ברכה: "${esc(it.card)}"</p>` : ''}
          ${it.gone ? '<p class="err">המוצר הזה כבר לא זמין. הסירו אותו כדי להמשיך.</p>' : ''}
          <div class="co__row">
            <div class="qty qty--sm" role="group" aria-label="כמות של ${esc(it.name)}">
              <button type="button" data-plus="${i}" aria-label="להוסיף אחד">+</button><output>${it.qty}</output><button type="button" data-minus="${i}" aria-label="להוריד אחד">−</button>
            </div>
            <button type="button" class="tlink co__rm" data-rm="${i}" aria-label="הסרת ${esc(it.name)} מהסל">הסרה</button>
            <span class="price co__line">${nis(it.price * it.qty)}</span>
          </div>
        </div>
      </li>`).join('');
    const sub = c.reduce((t, it) => t + it.price * it.qty, 0);
    const fee = method() === 'pickup' || sub >= FREE_FROM ? 0 : FEE;
    $('[data-co-sub]').textContent = nis(sub);
    $('[data-co-fee]').textContent = fee ? nis(fee) : 'חינם';
    const hasCard = c.some(it => it.card || (it.type === 'build' && (it.cardType || 'classic') !== 'none'));
    const styleBox = $('[data-co-style]'); styleBox.hidden = !(hasCard && sub < BONUS_FROM);
    const hand = !styleBox.hidden && form.elements.card_style.value === 'handwritten';
    $('[data-co-cardrow]').hidden = !hand;
    $('[data-co-total]').textContent = nis(sub + fee + (hand ? HAND : 0));
    /* how far from the free card or gift, and from free delivery */
    const perks = [];
    perks.push(sub >= BONUS_FROM ? '<li class="is-on">מגיע לכם כרטיס בכתב יד או מתנה קטנה מאיתנו, בחינם. בוחרים למטה.</li>'
      : `<li>עוד ${nis(BONUS_FROM - sub)} לכרטיס בכתב יד בחינם או מתנה קטנה מאיתנו</li>`);
    if (method() !== 'pickup') perks.push(sub >= FREE_FROM ? '<li class="is-on">המשלוח עליכם, חינם.</li>' : `<li>עוד ${nis(FREE_FROM - sub)} למשלוח חינם</li>`);
    $('[data-co-perks]').innerHTML = c.length ? perks.join('') : '';
    const bonus = $('[data-co-bonus]'); if (bonus) bonus.hidden = sub < BONUS_FROM;
    return c;
  }

  items.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const c = cart(); let i, focusSel;
    if ((i = b.dataset.plus) != null) { c[i].qty = Math.min(9, c[i].qty + 1); focusSel = `[data-plus="${i}"]`; }
    else if ((i = b.dataset.minus) != null) { if (c[i].qty > 1) c[i].qty--; focusSel = `[data-minus="${i}"]`; }
    else if ((i = b.dataset.rm) != null) { c.splice(+i, 1); focusSel = c.length ? `[data-rm="${Math.min(+i, c.length - 1)}"]` : null; }
    else return;
    save(c); render();
    const f = focusSel && $(focusSel); if (f) f.focus(); else if (!c.length) $('[data-co-empty] a').focus();
  });

  /* the free card or gift: the text box only for the card */
  $$('input[name=bonus]', form).forEach(r => r.addEventListener('change', () => { const card = form.elements.bonus.value === 'card'; $('[data-co-bonus-card]').hidden = !card; $('[data-co-bonus-gift-note]').hidden = card; }));
  $$('input[name=card_style]', form).forEach(r => r.addEventListener('change', render));

  /* delivery or pickup */
  const addr = $('[data-co-addr]');
  const onMethod = () => { const pick = method() === 'pickup'; addr.hidden = pick; $('[data-co-pickup-note]').hidden = !pick; render(); };
  $$('input[name=method]', form).forEach(r => r.addEventListener('change', onMethod));

  /* date: today or later (Israel time), never Saturday */
  const dateEl = $('#co-date');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
  const plus = (iso, d) => { const x = new Date(iso + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
  dateEl.min = today; dateEl.max = plus(today, 60);
  let first = plus(today, 1); if (new Date(first + 'T12:00:00Z').getUTCDay() === 6) first = plus(first, 1);
  dateEl.value = first;

  /* validation, then send */
  const PH = /^0\d{8,9}$/;
  const phone = v => v.replace(/[^\d+]/g, '').replace(/^\+972/, '0');
  const setErr = (el, msg) => {
    const e = document.getElementById(el.id + '-err');
    el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (e) { e.textContent = msg || ''; e.hidden = !msg; }
  };
  const checks = {
    name: v => v.trim().length >= 2 ? '' : 'כתבו שם מלא.',
    phone: v => PH.test(phone(v)) ? '' : 'כתבו טלפון ישראלי, למשל 050-1234567.',
    email: v => !v.trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim()) ? '' : 'כתבו מייל עם @, למשל name@example.com.',
    city: v => method() === 'pickup' || v.trim().length >= 2 ? '' : 'כתבו עיר.',
    street: v => method() === 'pickup' || v.trim().length >= 3 ? '' : 'כתבו רחוב ומספר.',
    recipient_phone: v => !v.trim() || PH.test(phone(v)) ? '' : 'הטלפון של מקבל המתנה לא נראה תקין.',
    date: v => !v || v < today || v > dateEl.max ? 'בחרו תאריך מהיום ועד חודשיים קדימה.' : new Date(v + 'T12:00:00Z').getUTCDay() === 6 ? 'בשבת אין משלוחים. בחרו יום אחר.' : ''
  };
  Object.keys(checks).forEach(n => { const el = form.elements[n]; el.addEventListener('input', () => { if (el.getAttribute('aria-invalid') === 'true') setErr(el, checks[n](el.value)); }); });

  const status = $('[data-co-status]'), send = $('[data-co-send]');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    status.hidden = true;
    let bad = null;
    Object.keys(checks).forEach(n => { const el = form.elements[n]; const m = checks[n](el.value); setErr(el, m); if (m && !bad) bad = el; });
    const c = cart().map(fresh);
    if (c.some(it => it.gone)) { status.textContent = 'יש בסל מוצר שכבר לא זמין. הסירו אותו כדי להמשיך.'; status.hidden = false; $('.co__item.is-gone .co__rm').focus(); return; }
    if (bad) { bad.focus(); return; }
    if (!C) { status.textContent = 'אין חיבור לשרת ההזמנות.'; status.hidden = false; return; }
    const f = form.elements;
    const body = {
      name: f.name.value, phone: f.phone.value, email: f.email.value, method: method(),
      city: f.city.value, street: f.street.value, recipient_name: f.recipient_name.value, recipient_phone: f.recipient_phone.value,
      date: f.date.value, notes: f.notes.value, website: f.website.value,
      bonus: $('[data-co-bonus]').hidden ? null : f.bonus.value, bonus_card: f.bonus_card.value,
      card_style: $('[data-co-style]').hidden ? 'printed' : f.card_style.value,
      items: cart().map(it => it.type === 'product'
        ? { type: 'product', id: it.id, size: it.size, qty: it.qty, card: it.card || '' }
        : { type: 'build', size: it.size, color: it.color, flower: it.flower, extras: it.extras, cardType: it.cardType, card: it.card || '', qty: it.qty })
    };
    send.disabled = true; send.textContent = 'שולחים…';
    try {
      const r = await fetch(`${C.url}/functions/v1/create-order`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.key }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const el = j.field && form.elements[j.field];
        if (el) { setErr(el, j.error); el.focus(); }
        else { status.textContent = j.error || 'לא הצלחנו לשלוח את ההזמנה. נסו שוב בעוד רגע.'; status.hidden = false; status.focus && status.setAttribute('tabindex', '-1'); status.focus(); }
        send.disabled = false; send.textContent = 'שליחת ההזמנה';
        return;
      }
      save([]);
      location.href = `thanks.html?order=${encodeURIComponent(j.number)}&total=${encodeURIComponent(j.total)}`;
    } catch (x) {
      status.textContent = 'אין חיבור לאינטרנט כרגע. בדקו את החיבור ונסו שוב.'; status.hidden = false;
      send.disabled = false; send.textContent = 'שליחת ההזמנה';
    }
  });

  onMethod();
});
