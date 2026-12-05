// Entité v0.9.5: the in-app manual (native <dialog>). Reads texts from the strings files (ui.*, manual.*), never from the engine.
// It only reads the game state (page to open on, clock text) and never sends an event: opening it changes nothing, the clock keeps running.
// Page ids = 'intro', then 'cal' and every step of the engine ORDER (j1..j7, call, j8..j10). tests/v09-fr.mjs checks that each has a page in EN and FR.
export const pageIds = (order) => ['intro', 'cal', ...order];
const FIELDS = ['goal', 'case', 'phone', 'example', 'cost', 'hint'];

export function createManual({ order, state, str, getLang, setLang, voiceMode, setVoiceMode }) {
  const dlg = document.querySelector('#manual'); if (!dlg) return { open() {}, refresh() {}, close() {} };
  const $ = (s) => dlg.querySelector(s);
  const ids = pageIds(order);
  const sel = $('#manSel'), body = $('#manBody'), prev = $('#manPrev'), next = $('#manNext'), pos = $('#manPos');
  const lang = $('#manLang'), clock = $('#manClock'), note = $('#manClockNote');
  let idx = 0, timer = 0;

  const startPage = () => (state.phase === 'play' && ids.includes(state.game) ? ids.indexOf(state.game) : 0);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function fillSelect() {
    sel.replaceChildren(...ids.map((id, i) => { const o = el('option', '', str(`manual.pages.${id}.title`) || id); o.value = String(i); return o; }));
    sel.value = String(idx);
  }
  function render(keepScroll) {
    const id = ids[idx], labels = str('manual.labels') || {};
    const parts = [el('h2', 'man-h', str(`manual.pages.${id}.title`) || id)];
    for (const f of FIELDS) {
      const text = str(`manual.pages.${id}.${f}`); if (!text) continue;
      const sec = el('section', `man-sec man-${f}`);
      sec.append(el('h3', 'man-lbl', labels[f] || f), el('p', 'man-txt', text));
      parts.push(sec);
    }
    if (id === 'intro') parts.push(optionsBlock());
    body.replaceChildren(...parts);
    if (!keepScroll) body.scrollTop = 0;
    sel.value = String(idx);
    prev.disabled = idx === 0; next.disabled = idx === ids.length - 1;
    pos.textContent = str('ui.pageOf', { n: idx + 1, t: ids.length });
  }
  function optionsBlock() {
    const sec = el('section', 'man-sec man-opt');
    sec.append(el('h3', 'man-lbl', str('ui.voiceLabel')));
    const b = el('button', 'man-btn man-voice', ''); b.type = 'button'; b.id = 'manVoice';
    const paint = () => { b.textContent = voiceMode() === 'tts' ? str('ui.voiceTts') : str('ui.voiceRec'); };
    paint();
    b.addEventListener('click', () => { setVoiceMode(voiceMode() === 'tts' ? 'rec' : 'tts'); paint(); });
    sec.append(b, el('p', 'man-txt man-small', str('ui.voiceNote')));
    return sec;
  }
  function paintHead() {
    const other = getLang() === 'fr' ? 'en' : 'fr';
    lang.textContent = str('ui.langOther'); lang.lang = other; lang.setAttribute('aria-label', str('ui.langAria'));
    dlg.querySelectorAll('[data-t]').forEach((n) => { const v = str(n.dataset.t); if (typeof v === 'string') n.textContent = v; });
    sel.setAttribute('aria-label', str('ui.pages'));
  }
  function tickClock() {
    const tx = document.querySelector('#tmText')?.textContent || '';
    clock.textContent = tx.replace(/\s+/g, ':').replace(/^:|:$/g, '') || '12:00';
    note.textContent = str(state.phase === 'idle' ? 'ui.timerIdle' : state.phase === 'play' ? 'ui.timerRun' : 'ui.timerEnd');
  }
  let openedAt = 0;
  function open(page) {
    idx = Number.isInteger(page) ? page : startPage();
    paintHead(); fillSelect(); render(false); tickClock();
    openedAt = performance.now();
    if (!dlg.open) dlg.showModal();
    clearInterval(timer); timer = setInterval(tickClock, 250);
  }
  function tooSoon(e) {
    if (performance.now() - openedAt >= 400) return false;
    // leftover click after the ? tap: hits the dim margin (closes) or #manSel (opens the list). Leave Close / language / prev-next alone.
    const ghost = e.target === dlg || e.target === sel || (sel && sel.contains(e.target));
    if (!ghost) return false;
    e.preventDefault(); e.stopPropagation(); return true;
  }
  dlg.addEventListener('close', () => { clearInterval(timer); timer = 0; });
  dlg.addEventListener('pointerdown', (e) => { tooSoon(e); }, true);
  dlg.addEventListener('pointerup', (e) => { tooSoon(e); }, true);
  dlg.addEventListener('click', (e) => {
    if (tooSoon(e)) return;
    if (e.target === dlg) dlg.close();
  }, true);
  prev.addEventListener('click', () => { if (idx > 0) { idx--; render(false); } });
  next.addEventListener('click', () => { if (idx < ids.length - 1) { idx++; render(false); } });
  sel.addEventListener('change', () => { idx = Number(sel.value) || 0; render(false); });
  lang.addEventListener('click', () => { setLang(getLang() === 'fr' ? 'en' : 'fr'); refresh(); });
  function refresh() { if (!dlg.open) return; paintHead(); fillSelect(); render(true); tickClock(); }
  return { open, refresh, close: () => dlg.close(), get isOpen() { return dlg.open; } };
}
