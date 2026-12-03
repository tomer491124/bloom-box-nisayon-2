/* Bloom & Box – the thank-you screen: the logo draws itself in gold, then "תודה! ההזמנה בדרך" is written by the same
   gold nib as the greeting card. A pure function of the tick; the host only owns time. Reduced motion: everything at once. */
(() => {
  const cv = document.querySelector('[data-thanks-write]');
  if (!cv) return;
  /* the order number and total come back from the server in the address */
  const q = new URLSearchParams(location.search), num = q.get('order'), tot = q.get('total');
  const note = document.querySelector('.thx__note');
  if (note) note.textContent = /^\d+$/.test(num || '') && num !== '0'
    ? `מספר ההזמנה: ${num}${/^\d+$/.test(tot || '') ? ` · סה״כ ₪${tot}` : ''}. ניצור איתכם קשר בטלפון לתשלום ולאישור.`
    : 'ההזמנה התקבלה. ניצור איתכם קשר בטלפון לתשלום ולאישור.';
  let reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a11y-still');
  document.addEventListener('bb:a11y', e => { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || !!e.detail.still; });
  const W = 900, H = 170, TEXT = 'תודה! ההזמנה בדרך', START = 100, TPC = 5;   // the pen starts once the logo is drawn
  const chars = [...TEXT], ctx = cv.getContext('2d'), FONT = 'Frank Ruhl Libre';
  const C = { ink: '#FAFAFA', gold: '#B8941F', goldLight: '#D4AF37', goldSoft: '#E9CF73', goldDeep: '#8A6E14' };
  let scale = 1;
  function size() { scale = Math.min(2, Math.max(1, cv.clientWidth / W * (devicePixelRatio || 1))); cv.width = Math.round(W * scale); cv.height = Math.round(H * scale); }
  function nib(px, py, tick) {
    const bob = Math.sin(tick * .55) * 2;
    ctx.save(); ctx.translate(px, py - 14 + bob); ctx.rotate(-0.62); ctx.scale(1.5, 1.5);
    ctx.fillStyle = C.gold; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-7, -12, -5, -30); ctx.lineTo(5, -30); ctx.quadraticCurveTo(7, -12, 0, 0); ctx.fill();
    ctx.fillStyle = C.goldSoft; ctx.beginPath(); ctx.moveTo(0, -2); ctx.quadraticCurveTo(-3, -12, -2, -28); ctx.lineTo(0, -28); ctx.fill();
    ctx.strokeStyle = C.goldDeep; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -1); ctx.lineTo(0, -16); ctx.stroke();
    ctx.fillStyle = '#0B1712'; ctx.fillRect(-5.5, -46, 11, 17);
    ctx.restore();
  }
  function draw(tick) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(scale, 0, 0, scale, 0, 0);
    let size = 84; ctx.font = `300 ${size}px "${FONT}", Georgia, serif`;
    while (ctx.measureText(TEXT).width > W - 60 && size > 30) { size -= 2; ctx.font = `300 ${size}px "${FONT}", Georgia, serif`; }
    ctx.direction = 'rtl'; ctx.textAlign = 'right';
    const lw = ctx.measureText(TEXT).width, right = W / 2 + lw / 2, y = H / 2 + size * .34;
    const reached = reduce ? chars.length : Math.max(0, Math.min(chars.length, (tick - START) / TPC));
    if (reached <= 0) return true;
    const k = Math.floor(reached), wk = ctx.measureText(chars.slice(0, k).join('')).width;
    const wk1 = k < chars.length ? ctx.measureText(chars.slice(0, k + 1).join('')).width : wk;
    const front = right - (wk + (wk1 - wk) * (reached - k));
    ctx.save(); ctx.beginPath(); ctx.rect(front, 0, right - front + 6, H); ctx.clip(); ctx.fillStyle = C.ink; ctx.fillText(TEXT, right, y); ctx.restore();
    const dry = reduce ? 1 : Math.min(1, Math.max(0, (tick - (START + chars.length * TPC)) / 40));
    for (let b = 0; b < 5; b++) {
      ctx.save(); ctx.beginPath(); ctx.rect(front + b * 14, 0, 14, H); ctx.clip();
      ctx.globalAlpha = (.75 - b * .14) * (1 - dry); ctx.fillStyle = C.goldSoft; ctx.fillText(TEXT, right, y); ctx.restore();
    }
    const end = START + chars.length * TPC;
    if (!reduce && tick < end + 30) nib(front, y, tick);
    return !reduce && tick < end + 44;
  }
  const t0 = performance.now(); let raf = 0;
  const frame = () => { raf = 0; const tick = Math.floor((performance.now() - t0) / (1000 / 60)); if (draw(tick) && !document.hidden) raf = requestAnimationFrame(frame); };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  new ResizeObserver(() => { size(); kick(); }).observe(cv);
  document.addEventListener('visibilitychange', kick);
  if (document.fonts) document.fonts.load(`300 60px "${FONT}"`, 'תודה').then(kick, kick);
  size(); kick();
})();
