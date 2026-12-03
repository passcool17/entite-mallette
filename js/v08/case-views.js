// Case overrides of views.js: how each v0.8 épreuve looks and is played ON the real case (case08.html).
// Logic + solvers stay in ep-*.js and views.js. Here: CYD 2 content (big, short), banner text (long clues),
// and which real control does what (encoders, jacks, bars, hatches A/B, keys I/II, joystick, TRANSMIT).
// The host (case.js) merges { ...VIEWS[ep], ...CASE[ep] } so `this` still reaches the views.js helpers.
import { t, cap, h, G, sfx, tone, blip, later, every, wrong, finish, keyPair, knob, patchBay, jackRow, joystick, eyeCue, announce, wait, shownSeconds } from './core.js';
import { EPS, VIEWS } from './views.js';
import { CASEHW as HWX } from './case-hw.js';

const col = (c) => t('colour.' + c);
const big = (txt, id) => h('p', { class: 'c2-big', id }, txt);
const label = (txt) => h('p', { class: 'panel-label' }, txt);
const note = (txt, id) => h('p', { class: 'c2-note', id }, txt);
const $id = (id) => document.getElementById(id);

export const CASE = {
  // 1 · keypad + CYD2 log; shorter legend so it fits the small CYD 2 in portrait
  codebreaker: {
    screen(p) {
      const el = VIEWS.codebreaker.screen(p);
      const leg = el.querySelector('.legend');
      if (leg) leg.textContent = t('case.cb.legend');
      return el;
    },
  },

  // Liar (out of the default order, ?ep=liar only) · hatches A/B are the two doors. Bars 1 and 5 glow with the voice that speaks (Élec glow); bars 2–4 stay dark.
  liar: {
    banner(p) { return `${t('liar.left')}: “${this.stmt(p.say.L)}”  ${t('liar.right')}: “${this.stmt(p.say.R)}”`; },
    screen() { return h('div', {}, label(t('case.liar.panel')), big('A ? B', 'c2liar'), note(t('case.liar.note'))); },
    controls(p) {
      this.speak = (side, on) => { if (side === 'L' || side == null) HWX.setBar(0, on ? 8 : 0, 'teal'); if (side === 'R' || side == null) HWX.setBar(4, on ? 8 : 0, 'teal'); };
      jackRow({ sockets: false });
      HWX.hatches((i, el) => {
        const d = 'AB'[i];
        if (EPS.liar.check(p, d)) { HWX.openHatch(i); return finish(true); }
        HWX.hatchBoom(i); wrong(el);
      });
      HWX.onJoyPress(() => HWX.replay());
      return [];
    },
  },

  // 2 · bars 1–4 on the real sticks; bar 5 is live: E1 = lights, E2 = colour, press E1 or E2 to lock in
  nextinline: {
    screen() { return h('div', {}, label(t('case.nil.panel')), big('0 ×', 'c2nil'), note(t('case.nil.note'))); },
    controls(p) {
      const cols = EPS.nextinline.COLOURS; let n = 0, c = 0;
      p.bars.forEach((b, j) => HWX.setBar(j, b.count, b.colour));
      const show = () => { HWX.setBar(4, n, cols[c]); HWX.setBar4Dim(n === 0); const e = $id('c2nil'); if (e) { e.textContent = `${n} × ${col(cols[c])}`; e.dataset.c = cols[c]; } };
      const lock = () => { if (EPS.nextinline.check(p, { count: n, colour: cols[c] })) return finish(true); wrong(document.querySelector('#jacks')); };
      knob('E1', (d) => { n = (n + d + 9) % 9; show(); }, lock);
      knob('E2', (d) => { c = (c + d + cols.length) % cols.length; show(); }, lock);
      setTimeout(show);
      return [];
    },
  },

  // 3 · real cables into the 5 jacks (prototype step 2, rules in the banner)
  jacklogic: {
    banner(p) { return p.clues.map((c, k) => `${k + 1}. ${this.clue(c)}`).join('  '); },
    screen(p) { return h('div', {}, label(t('jacklogic.panel')), note(t('case.rulesInBanner', { n: p.clues.length }))); },
  },

  // 4 · the 10 words in the banner; E1 picks (CYD 2 shows it big), press E1 = try; bars 1–5 answer letter by letter
  wordlock: {
    banner(p) { return `${t('case.wl.words')}: ${p.words.map((w) => w.toUpperCase()).join(' · ')}`; },
    screen(p) {
      this.log = h('div', { class: 'wl-log', 'aria-live': 'polite' });
      return h('div', {}, label(t('case.wl.panel')), big(p.words[0].toUpperCase(), 'c2wl'), note('', 'c2wlTries'), this.log);
    },
    controls(p) {
      const V = this; let i = 0, left = p.budget; const tried = new Set();
      const paint = (fb) => { for (let j = 0; j < 5; j++) HWX.setBar(j, fb ? (fb[j] ? 8 : 0) : 0, fb && fb[j] === 2 ? 'green' : 'yellow'); };
      const show = () => { const w = p.words[i]; const e = $id('c2wl'); if (e) { e.textContent = w.toUpperCase(); e.classList.toggle('tried', tried.has(w)); } const n = $id('c2wlTries'); if (n) n.textContent = `${i + 1}/${p.words.length} · ${t('wordlock.tries', { n: left })}`; };
      knob('E1', (d) => { i = (i + d + p.words.length) % p.words.length; show(); }, () => {
        const w = p.words[i];
        if (EPS.wordlock.check(p, w)) { paint([2, 2, 2, 2, 2]); return finish(true); }
        const fb = EPS.wordlock.feedback(w, p.answer); paint(fb); sfx.key(); tried.add(w);
        V.log.append(h('div', { class: 'line', 'aria-label': `${w}: ${fb.map((f, j) => `${w[j].toUpperCase()} ${t('wordlock.fb' + f)}`).join(', ')}` }, V.word(w, fb)));
        left--;
        if (left <= 0) { wrong(document.querySelector('#jacks'), undefined, 'wordlock.out'); left = p.budget; tried.clear(); V.log.replaceChildren(); later(() => paint(null), 1500); }
        show();
      });
      show();
      return [];
    },
  },

  // 5 · touch the jacks (no cable needed); the sticks change colour; wiring map short on CYD 2, full text in the banner
  barflip: {
    banner(p) { return `${t('barflip.wire.' + p.wiring)}  ${t('case.bf.cycle')}`; },
    screen(p) {
      return h('div', {}, label(t('case.bf.panel')), h('div', { class: 'c2-map' }, Array.from({ length: p.n }, (_, j) => h('div', {}, `J${j + 1} → ${EPS.barflip.reach(p, j).map((x) => x + 1).join('+')}`))), note('', 'c2bfLeft'));
    },
    controls(p) {
      const B = EPS.barflip; let bars = p.start.slice(), left = p.budget;
      const paint = () => { for (let j = 0; j < 5; j++) if (j < p.n) HWX.setBar(j, 8, B.CYCLE[bars[j]]); else HWX.setBar(j, 0, 'red'); const e = $id('c2bfLeft'); if (e) e.textContent = t('barflip.left', { n: left }); };
      jackRow({ sockets: true, onJack: (j) => {
        if (j >= p.n) { sfx.key(); HWX.msg(t('barflip.unused', { j: j + 1 })); return; }
        sfx.note(j); for (const i of B.reach(p, j)) bars[i] = (bars[i] + 1) % 3; left--;
        if (bars.every((c) => c === B.TARGET)) { paint(); return finish(true); }
        if (left <= 0) { wrong(document.querySelector('#jacks'), undefined, 'barflip.out'); bars = p.start.slice(); left = p.budget; }
        paint();
      } });
      paint();
      return [];
    },
  },

  // 6 · E1 E2 E3 are the three dials (1–20, the KY-040's 20 detents). Press = listen. All open: hatch B swings open (reward).
  safecracker: {
    screen() { return h('div', {}, label(t('safecracker.panel')), h('div', { class: 'c2-dials', id: 'c2dials' }, [0, 1, 2].map((d) => h('span', { 'data-d': d }, '1'))), note('', 'listens')); },
    controls(p) {
      const S = EPS.safecracker; const v = p.start.slice(); let listens = S.BUDGET; const open = [false, false, false];
      const showL = () => { const e = $id('listens'); if (e) e.textContent = t('safecracker.listens', { n: listens }); };
      const show = (d) => { const e = document.querySelector(`#c2dials [data-d="${d}"]`); if (e) { e.textContent = String(v[d] + 1); e.classList.toggle('open', open[d]); } };
      [0, 1, 2].forEach((d) => knob(`E${d + 1}`, (x) => { if (open[d]) return; v[d] = (v[d] + x + S.DETENTS) % S.DETENTS; show(d); }, () => {
        if (listens <= 0 || open[d]) return;
        listens--; showL();
        const f = S.feedback(p, d, v[d]);
        if (f === 'L' || f === 'R') { [0, 1, 2].forEach((i) => setTimeout(() => tone(f, 1700, 0.03, 'square', 0.14), i * 90)); blip(f); }
        else { tone(null, 880, 0.25, 'triangle', 0.18); blip(null, 500); open[d] = true; HWX.encDone(d, true); show(d); }
        if (open.every(Boolean)) { if (S.check(p, S.code(v))) { HWX.openHatch(1); return finish(true); } }
        if (listens === 0) later(() => finish(false, t('safecracker.out')), 600);
      }));
      [0, 1, 2].forEach(show); setTimeout(showL);
      return [];
    },
  },

  // 7 · real sticks flash, eye turns GREEN or RED (CYD 1 tint), touch the jacks under the bars
  simon: {
    screen() { return h('div', {}, label(t('simon.panel')), big('', 'simon-st'), note(t('simon.legend'))); },
    controls(p) {
      const Sm = EPS.simon, COL = this.COL; let r = 0, k = 0, input = false;
      const flash = (j) => { HWX.setBar(j, 8, COL[j]); sfx.note(j); setTimeout(() => HWX.setBar(j, 0, 'red'), 380); };
      const st = (x) => { const e = $id('simon-st'); if (e) e.textContent = x; };
      jackRow({ sockets: true, onJack: (j) => {
        if (!input) return; flash(j);
        if (Sm.expected(p.rounds[r])[k] !== j) { input = false; wrong(document.querySelector('#jacks')); later(() => play(), 1300); return; }
        k++;
        if (k === p.rounds[r].seq.length) { input = false; r++; if (r === p.rounds.length) return finish(true); later(() => play(), 900); }
      } });
      const play = async () => {
        input = false; k = 0; const round = p.rounds[r];
        eyeCue(round.eye); st(t('simon.round', { r: r + 1, of: p.rounds.length })); announce(t('simon.eye.' + round.eye));
        await wait(900);
        for (const j of round.seq) { if (G.done) return; flash(j); await wait(650); }
        if (G.done) return; st(t('simon.yourTurn', { r: r + 1, of: p.rounds.length })); input = true;
      };
      this.play = play;
      HWX.onJoyPress(() => { if (input && k === 0) play(); });
      return [];
    },
    onStart() { later(() => this.play(), 600); },
  },

  // 8 · eye looks left or right (visual), both number sequences said in mono and listed in the banner, keypad 4 digits + #.
  gaze: {
    banner(p) { return `${t('liar.left')}: ${[...p.left].join(' ')}   ${t('liar.right')}: ${[...p.right].join(' ')}`; },
    screen() { return h('div', {}, label(t('case.gaze.panel'))); },  // note dropped: the keypad hint + banner already say watch the eye / # = enter
    controls(p) {
      const kp = HWX.keypad(4, (code) => { if (EPS.gaze.check(p, code)) return finish(true); wrong(document.querySelector('#keypad')); kp.lock(); });
      HWX.onJoyPress(() => HWX.replay());
      return [];
    },
  },

  // 9 · green lights on the real sticks, TM1637 last digit, keys I + II together
  clocklock: {
    screen() { return h('div', {}, label(t('clocklock.panel')), big('', 'c2clock'), note(t('clocklock.screen'))); },
    controls(p) {
      p.bars.forEach((b, j) => HWX.setBar(j, b.count, b.colour));
      const keys = keyPair(() => { const d = shownSeconds() % 10; if (EPS.clocklock.check(p, d)) return finish(true); wrong(document.querySelector('#keyRow')); });
      every(() => { const e = $id('c2clock'); if (e) e.textContent = `…${shownSeconds() % 10}`; }, 200);
      void keys; return [];
    },
  },

  // 10 · five real cables already in, bars drain, clues spoken in mono (also numbered in the banner); pull one cable
  lastcut: {
    banner(p) { return p.clues.map((c, i) => `${i + 1}. ${this.clue(c)}`).join('  '); },
    screen() { return h('div', {}, label(t('case.lc.panel')), big('', 'c2lc'), note(t('case.lc.note'))); },
    controls(p) {
      const L = EPS.lastcut, colours = L.COLOURS; let level = L.LEDS;
      const home = colours.map((_, c) => p.arr.indexOf(c));
      const bars = () => { const pl = bay.plugged; for (let j = 0; j < 5; j++) { const c = pl.indexOf(j); HWX.setBar(j, c >= 0 ? level : 0, c >= 0 ? colours[c] : 'red'); } const e = $id('c2lc'); if (e) { e.textContent = '▮'.repeat(level) + '▯'.repeat(L.LEDS - level); e.classList.toggle('hot', level <= L.WINDOW); } };
      const bay = patchBay(colours, { onPort: () => {}, onJack: (j) => {
        const pl = bay.plugged, c = pl.indexOf(j); if (c < 0) return;
        sfx.key(); pl[c] = null; bay.plugged = pl; bars();
        const when = level <= L.WINDOW ? 'window' : 'early';
        if (L.check(p, { jack: j, when })) return finish(true);
        wrong(document.querySelector('#jacks'), 10, j === p.answer.jack ? 'lastcut.early' : 'app.wrong');
        later(() => { const q = bay.plugged; q[c] = j; bay.plugged = q; bars(); }, 900);
      } });
      bay.plugged = home;
      this.go = () => { every(() => { level = level > 0 ? level - 1 : L.LEDS; if (level === L.LEDS) tone(null, 520, 0.1, 'triangle', 0.1); else if (level <= L.WINDOW) tone(null, 1100, 0.05, 'square', 0.08); bars(); }, 1250); };
      HWX.onJoyPress(() => HWX.replay());
      setTimeout(() => { bay.draw(); bars(); });
      return [];
    },
    onStart() { this.go(); },
  },

  // 11 · the 5 moves on the real case: keys I+II, pull the black cable from jack 5, press E5, press the joystick, real TRANSMIT
  handshake: {
    banner(p) { return p.clues.map((c, k) => `${k + 1}. ${this.clue(c)}`).join('  '); },
    screen(p) { return h('div', {}, label(t('handshake.panel')), big('0/5', 'c2hs'), note(t('case.hs.moves'))); },
    controls(p) {
      let step = 0;
      const bay = patchBay(['purple'], { onPort: () => {}, onJack: (j) => { const pl = bay.plugged; if (pl[0] !== j) return; pl[0] = null; bay.plugged = pl; act('cable'); } });
      bay.plugged = [4];
      const progress = () => { for (let j = 0; j < 5; j++) HWX.setBar(j, j < step ? 8 : 0, 'green'); const e = $id('c2hs'); if (e) e.textContent = `${step}/5`; };
      const reset = () => { step = 0; keys.reset(); HWX.encDone(4, false); HWX.txReset(); bay.plugged = [4]; progress(); };
      const act = (a) => {
        if (G.done) return;
        if (p.answer[step] !== a) { wrong(document.querySelector('.base')); later(reset, 400); return; }
        sfx.good(); step++; progress();
        if (a === 'knob') HWX.encDone(4, true);
        if (step === 5) finish(true);
      };
      const keys = keyPair(() => act('keys'));
      knob('E5', () => {}, () => act('knob'));
      HWX.onJoyPress(() => act('stick'));
      HWX.onTransmit(() => act('transmit'));
      setTimeout(() => { bay.draw(); progress(); });
      return [];
    },
  },
};
void cap; void joystick;
