/* Bloom & Box – loads the products from Supabase and brings the page up to date.
   The HTML already holds the products as they were at build time, so if the
   database can't be reached the page still works with those. */
(() => {
  const C = window.BB_SUPABASE;
  const KNOWN = ['hatbox', 'bouquet', 'chocbox', 'tulips', 'giftbox', 'hydrangea', 'minibox', 'daisies'];
  const CAT = { bouquets: 'זרים', boxes: 'מארזים', plants: 'עציצים' };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const imgOf = p => p.image_url || (KNOWN.includes(p.id) ? `img/p/${p.id}.webp` : 'img/p/none.svg');
  window.BB_IMG = imgOf;

  /* database row -> the shape site.js and cardwriter.js already use */
  const toSite = r => ({
    id: r.id, cat: r.cat, occ: r.occasions || [], name: r.name, price: r.price, badge: r.badge || '',
    short: r.short || '', body: r.body || '', alt: r.alt || r.name, image_url: r.image_url,
    colors: (r.colors || []).map(c => [c.id, c.name, c.hex]),
    sizes: (r.sizes || []).length ? r.sizes.map(s => [s.name, s.price]) : null,
    size_default: r.size_default || 0,
    spec: (r.spec || []).map(s => [s.label, s.value])
  });

  const timeout = ms => new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms));
  const load = C ? Promise.race([
    fetch(`${C.url}/rest/v1/products?select=*&is_visible=eq.true&order=sort.asc,created_at.asc`, { headers: { apikey: C.key } })
      .then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))),
    timeout(2500)
  ]).then(rows => rows.map(toSite)).catch(() => null) : Promise.resolve(null);

  const domReady = new Promise(ok => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', ok, { once: true }) : ok());

  const ADD_IC = '<svg class="ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><svg class="ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  const card = (p, i) => `<article class="pcard" data-unfold style="--i:${i % 4}" data-cat="${esc(p.cat)}" data-occ="${esc(p.occ.join(' '))}" data-price="${+p.price}">
        <a class="pcard__link" href="product.html#${esc(p.id)}">
          <div class="pcard__img">${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}<img data-vt="${esc(p.id)}" src="${esc(imgOf(p))}" alt="${esc(p.alt)}" width="720" height="720" loading="lazy" decoding="async"></div>
          <h3 class="pcard__name">${esc(p.name)}</h3>
        </a>
        <p class="pcard__line">${esc(p.short)}</p>
        <div class="pcard__foot">
          <span class="price">₪${+p.price}</span>
          <button class="addbtn" type="button" data-quick-add="${esc(p.id)}" aria-label="הוספת ${esc(p.name)} לסל">${ADD_IC}</button>
        </div>
      </article>`;

  /* a card already on the page: refresh it, or hide it if the product is gone or hidden */
  const patch = (el, byId) => {
    const a = el.querySelector('.pcard__link'); if (!a) return;
    const id = (a.getAttribute('href') || '').split('#')[1];
    const p = byId[id];
    if (!p) { el.remove(); return; }
    el.dataset.cat = p.cat; el.dataset.occ = p.occ.join(' '); el.dataset.price = p.price;
    const n = el.querySelector('.pcard__name'); if (n) n.textContent = p.name;
    const l = el.querySelector('.pcard__line'); if (l) l.textContent = p.short;
    const pr = el.querySelector('.price'); if (pr) pr.textContent = '₪' + p.price;
    const im = el.querySelector('.pcard__img img'); if (im) { const src = imgOf(p); if (im.getAttribute('src') !== src) im.src = src; im.alt = p.alt; }
    const box = el.querySelector('.pcard__img');
    let b = el.querySelector('.pcard__img .badge');
    if (p.badge) { if (!b) { b = document.createElement('span'); b.className = 'badge'; box.prepend(b); } b.textContent = p.badge; }
    else if (b) b.remove();
    const add = el.querySelector('[data-quick-add]'); if (add) add.setAttribute('aria-label', `הוספת ${p.name} לסל`);
  };

  window.BB_READY = Promise.all([load, domReady]).then(([list]) => {
    if (!list) return;                       // offline: keep what the HTML has
    window.BB_PRODUCTS = list;
    const byId = Object.fromEntries(list.map(p => [p.id, p]));

    /* the shop: the whole grid comes from the database, so new products show up */
    const grid = document.querySelector('[data-grid]');
    if (grid) grid.innerHTML = list.map(card).join('');

    /* home page and "you may also like": refresh the cards that are there */
    document.querySelectorAll('.pcard').forEach(el => { if (!grid || !grid.contains(el)) patch(el, byId); });

    /* the signature section on the home page */
    const sig = byId.hatbox, sizes = document.querySelector('.sig3 .sizes-list');
    if (sizes && sig && sig.sizes) sizes.innerHTML = sig.sizes.map(([n, pr]) => `<li><span>${esc(n)}</span><span class="price">₪${+pr}</span></li>`).join('');
    const sigSec = document.querySelector('.sig3'); if (sigSec && !sig) sigSec.hidden = true;

    /* product page: an unknown or hidden product falls back to the first one */
    const pdp = document.querySelector('[data-pdp]');
    if (pdp) { const id = location.hash.slice(1); if (id && !byId[id] && list[0]) history.replaceState(null, '', '#' + list[0].id); }
    window.BB_CAT = CAT;
  });
})();
