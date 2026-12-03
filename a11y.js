/* Bloom & Box – floating accessibility menu.
   Text size (normal / 110% / 125%), high contrast, highlighted links and buttons, readable font, stop motion, reset.
   Choices live in localStorage ('bb-a11y') and are put on <html> as classes; an inline script in <head> applies them
   before the first paint. Keyboard: the button opens it, focus moves in, Esc closes and returns focus. */
(() => {
  const KEY = 'bb-a11y', html = document.documentElement;
  const btn = document.querySelector('[data-a11y-btn]'), panel = document.querySelector('[data-a11y-panel]');
  if (!btn || !panel) return;
  const DEF = { text: 100, contrast: false, links: false, font: false, still: false };
  const load = () => { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { ...DEF }; } };
  const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
  let state = load();
  const status = panel.querySelector('[data-a11y-status]');

  function apply(announce) {
    html.classList.toggle('a11y-text-110', state.text === 110);
    html.classList.toggle('a11y-text-125', state.text === 125);
    for (const k of ['contrast', 'links', 'font', 'still']) html.classList.toggle('a11y-' + k, !!state[k]);
    panel.querySelectorAll('[data-a11y-text]').forEach(r => { r.checked = +r.value === state.text; });
    panel.querySelectorAll('[data-a11y-toggle]').forEach(b => b.setAttribute('aria-pressed', !!state[b.dataset.a11yToggle]));
    const on = (state.text !== 100) + state.contrast + state.links + state.font + state.still;
    btn.classList.toggle('is-active', on > 0);
    document.dispatchEvent(new CustomEvent('bb:a11y', { detail: { ...state } }));   // the site stops or restarts its motion
    if (announce && status) status.textContent = announce;
  }

  /* open / close */
  let open = false;
  function setOpen(v, returnFocus) {
    open = v; panel.hidden = !v; btn.setAttribute('aria-expanded', v);
    if (v) { const first = panel.querySelector('input:checked, button, input'); if (first) first.focus(); }
    else if (returnFocus) btn.focus();
  }
  btn.addEventListener('click', () => setOpen(!open, true));
  panel.querySelector('[data-a11y-close]').addEventListener('click', () => setOpen(false, true));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false, true); } }, true);
  document.addEventListener('pointerdown', e => { if (open && !panel.contains(e.target) && !btn.contains(e.target)) setOpen(false, false); });
  panel.addEventListener('focusout', e => { if (open && e.relatedTarget && !panel.contains(e.relatedTarget) && e.relatedTarget !== btn) setOpen(false, false); });

  /* controls */
  const LBL = { contrast: 'ניגודיות גבוהה', links: 'הדגשת קישורים וכפתורים', font: 'גופן קריא', still: 'עצירת אנימציות' };
  panel.querySelectorAll('[data-a11y-text]').forEach(r => r.addEventListener('change', () => {
    state.text = +r.value; save(state); apply(state.text === 100 ? 'גודל הטקסט חזר לרגיל' : `הטקסט הוגדל ל-${state.text}%`);
  }));
  panel.querySelectorAll('[data-a11y-toggle]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.a11yToggle; state[k] = !state[k]; save(state); apply(`${LBL[k]} ${state[k] ? 'הופעלה' : 'כובתה'}`);
  }));
  panel.querySelector('[data-a11y-reset]').addEventListener('click', () => {
    state = { ...DEF }; try { localStorage.removeItem(KEY); } catch (e) {} apply('כל הגדרות הנגישות אופסו');
  });
  apply();
})();
