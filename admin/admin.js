/* Bloom & Box – admin. Talks to Supabase directly over its REST API (no libraries).
   Only signed-in admins can change anything: the database checks it, not this file. */
(() => {
  /* refuse to run inside someone else's frame (clickjacking) */
  if (window.top !== window.self) { document.body.innerHTML = '<p style="padding:24px">אתר הניהול לא נפתח בתוך אתר אחר. <a href="' + location.href + '" target="_top">פתיחה בחלון רגיל</a></p>'; return; }
  const C = window.BB_SUPABASE;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const KNOWN = ['hatbox', 'bouquet', 'chocbox', 'tulips', 'giftbox', 'hydrangea', 'minibox', 'daisies'];
  const CAT = { bouquets: 'זר', boxes: 'מארז', plants: 'עציץ' };
  const imgOf = p => p.image_url || (KNOWN.includes(p.id) ? `../img/p/${p.id}.webp` : '../img/p/none.svg');
  const status = $('[data-status]');
  const say = (t, bad) => { status.textContent = t; status.classList.toggle('is-bad', !!bad); if (t && !bad) setTimeout(() => { if (status.textContent === t) status.textContent = ''; }, 4000); };

  /* ---------- session ---------- */
  const KEY = 'bb-admin-session';
  let session = null;
  try { session = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  const keep = s => { session = s; try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch (e) {} };

  const authCall = (path, body) => fetch(`${C.url}/auth/v1/${path}`, {
    method: 'POST', headers: { apikey: C.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.msg || j.error_description || j.message || 'error'), { code: j.error_code || j.error || r.status }); return j; });
  const stamp = j => ({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, email: j.user && j.user.email });

  async function token() {
    if (!session) return null;
    if (Date.now() < session.expires_at - 60000) return session.access_token;
    try { keep(stamp(await authCall('token?grant_type=refresh_token', { refresh_token: session.refresh_token }))); return session.access_token; }
    catch (e) { keep(null); return null; }
  }

  async function api(path, { method = 'GET', body, headers = {}, raw } = {}) {
    const t = await token();
    if (!t) { show('login'); throw new Error('signed-out'); }
    const r = await fetch(`${C.url}${path}`, {
      method, body: raw ? body : body && JSON.stringify(body),
      headers: Object.assign({ apikey: C.key, Authorization: `Bearer ${t}` }, raw ? {} : { 'Content-Type': 'application/json' }, headers)
    });
    if (r.status === 401) { keep(null); show('login'); throw new Error('signed-out'); }
    const txt = await r.text(); const j = txt ? JSON.parse(txt) : null;
    if (!r.ok) throw new Error((j && (j.message || j.error)) || 'HTTP ' + r.status);
    return j;
  }

  /* ---------- views ---------- */
  const show = name => {
    $$('[data-view]').forEach(v => { v.hidden = v.dataset.view !== name; });
    $('[data-logout]').hidden = !session;
    const inApp = ['list', 'orders', 'edit'].includes(name);
    $('[data-tabs]').hidden = !inApp;
    $$('[data-tab]').forEach(t => { const on = t.dataset.tab === name || (name === 'edit' && t.dataset.tab === 'list'); on ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current'); });
    const h = $(`[data-view="${name}"] h1`); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    scrollTo(0, 0);
  };

  const ERR = {
    invalid_credentials: 'האימייל או הסיסמה לא נכונים.',
    email_not_confirmed: 'צריך קודם לאשר את המייל: לחצו על הקישור שנשלח אליכם.',
    user_already_exists: 'כבר יש חשבון עם המייל הזה. אפשר פשוט להיכנס.',
    weak_password: 'הסיסמה חלשה מדי. כדאי לפחות 8 תווים, עם אותיות ומספרים.',
    over_email_send_rate_limit: 'נשלחו יותר מדי מיילים. נסו שוב בעוד כמה דקות.',
    signup_disabled: 'ההרשמה סגורה. אפשר רק להיכנס עם חשבון קיים.'
  };
  const errText = e => ERR[e.code] || (e.message === 'Failed to fetch' ? 'אין חיבור לשרת. בדקו את האינטרנט ונסו שוב.' : 'משהו השתבש: ' + e.message);
  const showErr = (el, t) => { el.textContent = t; el.hidden = !t; };

  $('[data-login]').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, err = $('[data-login-err]');
    if (!f.email.value || !f.password.value) return showErr(err, 'צריך למלא אימייל וסיסמה.');
    showErr(err, ''); f.querySelector('button').disabled = true;
    try { keep(stamp(await authCall('token?grant_type=password', { email: f.email.value.trim(), password: f.password.value }))); f.reset(); await start(); }
    catch (x) { showErr(err, errText(x)); }
    f.querySelector('button').disabled = false;
  });
  $('[data-logout]').addEventListener('click', async () => {
    const t = session && session.access_token;
    keep(null); show('login'); say('יצאתם מהחשבון.');
    if (t) fetch(`${C.url}/auth/v1/logout`, { method: 'POST', headers: { apikey: C.key, Authorization: `Bearer ${t}` } }).catch(() => {});
  });

  /* ---------- list ---------- */
  let products = [];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function loadList() {
    products = await api('/rest/v1/products?select=*&order=sort.asc,created_at.asc');
    const ul = $('[data-plist]');
    ul.innerHTML = products.length ? products.map(p => `
      <li class="pitem${p.is_visible ? '' : ' is-hidden'}">
        <img src="${esc(imgOf(p))}" alt="" width="72" height="72" loading="lazy">
        <div class="pitem__txt">
          <p class="pitem__name">${esc(p.name)}</p>
          <p class="pitem__meta">${CAT[p.cat] || ''} · ₪${p.price}${p.is_visible ? '' : ' · <span class="tag">מוסתר</span>'}</p>
        </div>
        <div class="pitem__act">
          <button type="button" class="btn btn--small" data-edit="${esc(p.id)}" aria-label="עריכת ${esc(p.name)}">עריכה</button>
          <button type="button" class="btn btn--small btn--quiet" data-toggle="${esc(p.id)}" aria-label="${p.is_visible ? 'הסתרת' : 'הצגת'} ${esc(p.name)} באתר">${p.is_visible ? 'הסתרה' : 'הצגה'}</button>
        </div>
      </li>`).join('') : '<li class="empty">עוד אין מוצרים. לחצו "מוצר חדש" כדי להוסיף.</li>';
  }
  $('[data-plist]').addEventListener('click', async e => {
    const ed = e.target.closest('[data-edit]'), tg = e.target.closest('[data-toggle]');
    if (ed) openEditor(products.find(p => p.id === ed.dataset.edit));
    if (tg) {
      const p = products.find(x => x.id === tg.dataset.toggle); tg.disabled = true;
      try { await api(`/rest/v1/products?id=eq.${encodeURIComponent(p.id)}`, { method: 'PATCH', body: { is_visible: !p.is_visible } });
        await loadList(); say(p.is_visible ? `"${p.name}" הוסתר מהאתר.` : `"${p.name}" מוצג שוב באתר.`);
        const again = $(`[data-toggle="${CSS.escape(p.id)}"]`); if (again) again.focus(); }
      catch (x) { if (x.message !== 'signed-out') say(errText(x), true); tg.disabled = false; }
    }
  });
  $('[data-new]').addEventListener('click', () => openEditor(null));

  /* ---------- editor ---------- */
  const form = $('[data-editor]');
  let editing = null, newFile = null;
  const F = n => form.elements.namedItem(n);

  const rowWrap = (box, html) => { const d = document.createElement('div'); d.className = 'rowx'; d.innerHTML = html; box.append(d); return d; };
  const removeBtn = what => `<button type="button" class="x" data-remove aria-label="הסרת ${what}">×</button>`;
  let uid = 0;
  const addSize = (name = '', price = '', on = false) => {
    const i = ++uid;
    rowWrap($('[data-sizes]'), `<label class="radio"><input type="radio" name="size_default" ${on ? 'checked' : ''} aria-label="גודל ברירת מחדל"></label>
      <div class="field"><label for="sz-n${i}">שם הגודל</label><input id="sz-n${i}" data-sn value="${esc(name)}" maxlength="30" placeholder="רגיל"></div>
      <div class="field"><label for="sz-p${i}">מחיר ₪</label><input id="sz-p${i}" data-sp type="number" min="0" max="99999" inputmode="numeric" value="${esc(price)}" dir="ltr"></div>${removeBtn('הגודל')}`);
  };
  const addColor = (name = '', hex = '#1f3d33') => {
    const i = ++uid;
    rowWrap($('[data-colors]'), `<div class="field"><label for="c-n${i}">שם הצבע</label><input id="c-n${i}" data-cn value="${esc(name)}" maxlength="20"></div>
      <div class="field field--color"><label for="c-h${i}">צבע</label><input id="c-h${i}" data-ch type="color" value="${esc(hex)}"></div>${removeBtn('הצבע')}`);
  };
  const addSpec = (label = '', value = '') => {
    const i = ++uid;
    rowWrap($('[data-spec]'), `<div class="field"><label for="sp-l${i}">מה</label><input id="sp-l${i}" data-sl value="${esc(label)}" maxlength="30" placeholder="למשל: גובה"></div>
      <div class="field"><label for="sp-v${i}">פירוט</label><input id="sp-v${i}" data-sv value="${esc(value)}" maxlength="60" placeholder="כ-45 ס״מ"></div>${removeBtn('הפרט')}`);
  };
  $('[data-add-size]').addEventListener('click', () => { addSize(); $('[data-sizes] .rowx:last-child [data-sn]').focus(); });
  $('[data-add-color]').addEventListener('click', () => { addColor(); $('[data-colors] .rowx:last-child [data-cn]').focus(); });
  $('[data-add-spec]').addEventListener('click', () => { addSpec(); $('[data-spec] .rowx:last-child [data-sl]').focus(); });
  form.addEventListener('click', e => {
    const x = e.target.closest('[data-remove]'); if (!x) return;
    const box = x.closest('.rows'), row = x.closest('.rowx');
    if (box.matches('[data-sizes]') && box.children.length === 1) { say('צריך להשאיר לפחות מחיר אחד.', true); return; }
    const wasOn = row.querySelector('input[type=radio]:checked');
    row.remove();
    if (wasOn) { const r = box.querySelector('input[type=radio]'); if (r) r.checked = true; }
    const next = box.querySelector('input:not([type=radio])'); (next || box.nextElementSibling).focus();
  });

  function openEditor(p) {
    editing = p; newFile = null; form.reset();
    $('[data-file]').value = ''; $('[data-file-name]').textContent = '';
    $$('.err', form).forEach(e => { e.hidden = true; });
    $$('[aria-invalid]', form).forEach(e => e.removeAttribute('aria-invalid'));
    ['sizes', 'colors', 'spec'].forEach(k => { $(`[data-${k}]`).innerHTML = ''; });
    $('[data-edit-title]').textContent = p ? `עריכה: ${p.name}` : 'מוצר חדש';
    $('[data-delete]').hidden = !p;
    const d = p || { name: '', cat: 'boxes', occasions: [], badge: '', short: '', body: '', alt: '', sizes: [{ name: 'רגיל', price: '' }], size_default: 0, colors: [], spec: [], is_visible: true, sort: products.length };
    F('name').value = d.name; F('cat').value = d.cat; F('badge').value = d.badge || ''; F('short').value = d.short; F('body').value = d.body;
    F('alt').value = d.alt; F('sort').value = d.sort; F('is_visible').checked = d.is_visible;
    $$('[data-occ] input').forEach(c => { c.checked = (d.occasions || []).includes(c.value); });
    (d.sizes.length ? d.sizes : [{ name: 'רגיל', price: d.price }]).forEach((s, i) => addSize(s.name, s.price, i === (d.size_default || 0)));
    (d.colors || []).forEach(c => addColor(c.name, c.hex));
    (d.spec || []).forEach(s => addSpec(s.label, s.value));
    const img = $('[data-preview]'); img.src = p ? imgOf(p) : '../img/p/none.svg';
    show('edit');
  }
  $$('[data-back]').forEach(b => b.addEventListener('click', () => { show('list'); }));

  /* image: shrink in the browser to at most 1200px webp before uploading */
  $('[data-file]').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { say('אפשר להעלות רק JPG, PNG או WEBP.', true); e.target.value = ''; return; }
    try {
      const bmp = await createImageBitmap(f);
      const k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      newFile = await new Promise(ok => cv.toBlob(ok, 'image/webp', 0.85));
      if (!newFile || newFile.type !== 'image/webp') newFile = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.85));
      $('[data-preview]').src = URL.createObjectURL(newFile); $('[data-file-name]').textContent = 'נבחרה: ' + f.name;
      say('התמונה מוכנה. היא תעלה כשתלחצו "שמירה".');
    } catch (x) { say('לא הצלחנו לקרוא את התמונה. נסו קובץ אחר.', true); }
  });

  const slug = () => 'p-' + Date.now().toString(36);
  const pathOf = url => url && url.includes('/object/public/products/') ? decodeURIComponent(url.split('/object/public/products/')[1].split('?')[0]) : null;

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const nameErr = $('#e-name-err'), sizesErr = $('[data-sizes-err]');
    let bad = null;
    const name = F('name').value.trim();
    F('name').toggleAttribute('aria-invalid', !name); nameErr.hidden = !!name; nameErr.textContent = name ? '' : 'צריך לתת למוצר שם.';
    if (!name) bad = F('name');
    const rows = $$('[data-sizes] .rowx');
    const sizes = rows.map(r => ({ name: r.querySelector('[data-sn]').value.trim() || 'רגיל', price: r.querySelector('[data-sp]').value }));
    const badPrice = rows.find(r => { const v = r.querySelector('[data-sp]').value; return v === '' || +v < 0 || !Number.isInteger(+v); });
    sizesErr.hidden = !badPrice; sizesErr.textContent = badPrice ? 'לכל גודל צריך מחיר בשקלים, מספר שלם.' : '';
    rows.forEach(r => r.querySelector('[data-sp]').toggleAttribute('aria-invalid', r === badPrice));
    if (badPrice && !bad) bad = badPrice.querySelector('[data-sp]');
    if (bad) { bad.focus(); say('יש שדות שצריך לתקן.', true); return; }

    const def = Math.max(0, rows.findIndex(r => r.querySelector('input[type=radio]').checked));
    const clean = sizes.map(s => ({ name: s.name, price: +s.price }));
    const row = {
      name, cat: F('cat').value, badge: F('badge').value.trim() || null,
      occasions: $$('[data-occ] input:checked').map(c => c.value),
      short: F('short').value.trim(), body: F('body').value.trim(), alt: F('alt').value.trim() || name,
      sizes: clean, size_default: def, price: clean[def].price,
      colors: $$('[data-colors] .rowx').map((r, i) => ({ id: 'c' + (i + 1), name: r.querySelector('[data-cn]').value.trim(), hex: r.querySelector('[data-ch]').value })).filter(c => c.name),
      spec: $$('[data-spec] .rowx').map(r => ({ label: r.querySelector('[data-sl]').value.trim(), value: r.querySelector('[data-sv]').value.trim() })).filter(s => s.label && s.value),
      is_visible: F('is_visible').checked, sort: Math.max(0, parseInt(F('sort').value, 10) || 0)
    };
    const save = $('[data-save]'); save.disabled = true; save.textContent = 'שומר…';
    try {
      const id = editing ? editing.id : slug();
      if (newFile) {
        const ext = newFile.type === 'image/webp' ? 'webp' : 'jpg', path = `${id}-${Date.now().toString(36)}.${ext}`;
        await api(`/storage/v1/object/products/${path}`, { method: 'POST', body: newFile, raw: true, headers: { 'Content-Type': newFile.type, 'x-upsert': 'true', 'cache-control': '31536000' } });
        row.image_url = `${C.url}/storage/v1/object/public/products/${path}`;
        const old = editing && pathOf(editing.image_url);
        if (old) api(`/storage/v1/object/products/${old}`, { method: 'DELETE' }).catch(() => {});
      }
      if (editing) await api(`/rest/v1/products?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: row });
      else await api('/rest/v1/products', { method: 'POST', body: Object.assign({ id }, row) });
      await loadList(); show('list'); say(`"${name}" נשמר. האתר מתעדכן ברענון העמוד.`);
    } catch (x) { if (x.message !== 'signed-out') say('השמירה לא הצליחה: ' + errText(x).replace('משהו השתבש: ', ''), true); }
    save.disabled = false; save.textContent = 'שמירה';
  });

  /* delete, after a confirmation */
  const dlg = $('[data-confirm]');
  $('[data-delete]').addEventListener('click', () => {
    $('[data-confirm-text]').textContent = `"${editing.name}" יימחק מהחנות ומהאתר, יחד עם התמונה שהועלתה לו.`;
    dlg.showModal(); $('[data-confirm-no]').focus();
  });
  $('[data-confirm-no]').addEventListener('click', () => { dlg.close(); $('[data-delete]').focus(); });
  $('[data-confirm-yes]').addEventListener('click', async () => {
    const p = editing; dlg.close();
    try {
      await api(`/rest/v1/products?id=eq.${encodeURIComponent(p.id)}`, { method: 'DELETE' });
      const old = pathOf(p.image_url); if (old) api(`/storage/v1/object/products/${old}`, { method: 'DELETE' }).catch(() => {});
      await loadList(); show('list'); say(`"${p.name}" נמחק.`);
    } catch (x) { if (x.message !== 'signed-out') say(errText(x), true); }
  });

  /* ---------- orders ---------- */
  const STATUS = { awaiting_payment: 'ממתינה לתשלום', paid: 'שולמה', preparing: 'בהכנה', sent: 'נשלחה / נאספה', done: 'הושלמה', cancelled: 'בוטלה' };
  const fmtDate = iso => new Date(iso + (iso.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric', ...(iso.length > 10 ? { hour: '2-digit', minute: '2-digit' } : {}) });
  let orders = [];
  async function loadOrders() {
    const f = $('[data-o-filter]').value;
    const q = f === 'open' ? '&status=not.in.(done,cancelled)' : f === 'all' ? '' : `&status=eq.${f}`;
    orders = await api(`/rest/v1/orders?select=*&order=created_at.desc&limit=200${q}`);
    const waiting = (await api('/rest/v1/orders?select=id&status=eq.awaiting_payment&limit=100')).length;
    const badge = $('[data-new-count]'); badge.hidden = !waiting; badge.textContent = waiting; badge.setAttribute('aria-label', `${waiting} ממתינות לתשלום`);
    const ul = $('[data-olist]');
    ul.innerHTML = orders.length ? orders.map(o => `
      <li class="order st-${esc(o.status)}">
        <div class="order__head">
          <h2 class="order__num">הזמנה ${o.number}</h2>
          <span class="tag tag--${esc(o.status)}">${STATUS[o.status] || esc(o.status)}</span>
          <span class="order__when">התקבלה ${esc(fmtDate(o.created_at))}</span>
        </div>
        <div class="order__grid">
          <div>
            <p class="order__k">${o.method === 'pickup' ? 'איסוף עצמי' : 'משלוח'} · ${esc(fmtDate(o.delivery_date))}</p>
            <p><strong>${esc(o.customer_name)}</strong> · <a href="tel:${esc(o.customer_phone)}" dir="ltr">${esc(o.customer_phone)}</a>${o.customer_email ? ` · <a href="mailto:${esc(o.customer_email)}" dir="ltr">${esc(o.customer_email)}</a>` : ''}</p>
            ${o.method === 'delivery' ? `<p>${esc(o.street)}, ${esc(o.city)}</p>` : ''}
            ${o.recipient_name || o.recipient_phone ? `<p>למסור ל: ${esc(o.recipient_name || '')} ${o.recipient_phone ? `<a href="tel:${esc(o.recipient_phone)}" dir="ltr">${esc(o.recipient_phone)}</a>` : ''}</p>` : ''}
            ${o.notes ? `<p class="order__notes">הערות: ${esc(o.notes)}</p>` : ''}
          </div>
          <div>
            <ul class="order__items">${(o.items || []).map(it => `<li><span>${it.qty}× ${esc(it.name)}${it.size ? ` · ${esc(it.size)}` : ''}${it.detail ? `<small>${esc(it.detail)}</small>` : ''}${it.card ? `<small>ברכה: "${esc(it.card)}"</small>` : ''}</span><span>₪${it.line}</span></li>`).join('')}</ul>
            <p class="order__style${o.card_style === 'handwritten' ? ' is-hand' : ''}">ברכות: ${o.card_style === 'handwritten' ? `<strong>לכתוב ביד</strong>${o.card_fee ? ` (שולם ₪${o.card_fee})` : ' (בחינם, הטבה מ-₪350)'}` : 'להדפיס'}</p>
            ${o.bonus ? `<p class="order__bonus">מתנה מאיתנו (בחינם): ${o.bonus === 'card' ? `כרטיס ברכה בכתב יד${o.bonus_card ? ` – "${esc(o.bonus_card)}"` : ' – אם אין ברכה בהזמנה, לכתוב ברכה משלנו'}` : 'מתנה קטנה בהפתעה'}</p>` : ''}
            <p class="order__sum">${o.delivery_fee ? `משלוח ₪${o.delivery_fee} · ` : 'משלוח חינם · '}<strong>סה״כ ₪${o.total}</strong></p>
          </div>
        </div>
        <div class="order__act">
          <div class="field field--inline"><label for="st-${esc(o.id)}">מצב</label>
            <select id="st-${esc(o.id)}" data-status-for="${esc(o.id)}">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}"${k === o.status ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
          <div class="field order__note"><label for="nt-${esc(o.id)}">הערה פנימית (רק אתה רואה)</label>
            <textarea id="nt-${esc(o.id)}" rows="1" maxlength="400" data-note-for="${esc(o.id)}">${esc(o.admin_note || '')}</textarea></div>
          <button type="button" class="btn btn--small" data-save-note="${esc(o.id)}">שמירת הערה</button>
        </div>
      </li>`).join('') : '<li class="empty">אין הזמנות להצגה.</li>';
  }
  $('[data-o-filter]').addEventListener('change', () => loadOrders().catch(x => { if (x.message !== 'signed-out') say(errText(x), true); }));
  $('[data-olist]').addEventListener('change', async e => {
    const sel = e.target.closest('[data-status-for]'); if (!sel) return;
    const o = orders.find(x => x.id === sel.dataset.statusFor); const prev = o.status;
    try { await api(`/rest/v1/orders?id=eq.${encodeURIComponent(o.id)}`, { method: 'PATCH', body: { status: sel.value } });
      o.status = sel.value; say(`הזמנה ${o.number}: ${STATUS[sel.value]}.`);
      const li = sel.closest('.order'); li.className = `order st-${sel.value}`; const tag = li.querySelector('.tag'); tag.className = `tag tag--${sel.value}`; tag.textContent = STATUS[sel.value]; }
    catch (x) { sel.value = prev; if (x.message !== 'signed-out') say('העדכון לא הצליח: ' + errText(x), true); }
  });
  $('[data-olist]').addEventListener('click', async e => {
    const b = e.target.closest('[data-save-note]'); if (!b) return;
    const o = orders.find(x => x.id === b.dataset.saveNote); const t = $(`[data-note-for="${CSS.escape(o.id)}"]`);
    b.disabled = true;
    try { await api(`/rest/v1/orders?id=eq.${encodeURIComponent(o.id)}`, { method: 'PATCH', body: { admin_note: t.value.trim() || null } }); o.admin_note = t.value.trim(); say(`ההערה להזמנה ${o.number} נשמרה.`); }
    catch (x) { if (x.message !== 'signed-out') say('השמירה לא הצליחה: ' + errText(x), true); }
    b.disabled = false;
  });
  $$('[data-tab]').forEach(t => t.addEventListener('click', async () => {
    try { if (t.dataset.tab === 'orders') await loadOrders(); else await loadList(); show(t.dataset.tab); }
    catch (x) { if (x.message !== 'signed-out') say(errText(x), true); }
  }));

  /* ---------- coming back from the confirmation email ---------- */
  const back = new URLSearchParams(location.hash.slice(1));
  if (back.get('access_token')) {
    keep({ access_token: back.get('access_token'), refresh_token: back.get('refresh_token'), expires_at: Date.now() + (+back.get('expires_in') || 3600) * 1000, email: '' });
    history.replaceState(null, '', location.pathname);
    setTimeout(() => say('המייל אושר. ברוכים הבאים!'), 0);
  } else if (back.get('error')) {
    history.replaceState(null, '', location.pathname);
    setTimeout(() => say(back.get('error_code') === 'otp_expired'
      ? 'הקישור שבמייל כבר שומש או שפג תוקפו. אם כבר לחצתם עליו פעם אחת, המייל מאושר: פשוט היכנסו עם האימייל והסיסמה.'
      : 'משהו השתבש בקישור שבמייל. נסו להיכנס עם האימייל והסיסמה.', true), 0);
  }

  /* ---------- start ---------- */
  async function start() {
    if (!(await token())) { show('login'); return; }
    try {
      const me = await api('/rest/v1/admins?select=user_id');
      if (!me.length) { $('[data-me]').textContent = session.email || ''; show('pending'); return; }
      await loadList(); await loadOrders(); show('orders');
    } catch (x) { if (x.message !== 'signed-out') { say(errText(x), true); show('login'); } }
  }
  start();
})();
