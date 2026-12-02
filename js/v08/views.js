// Entité v0.8 sandbox views, one per épreuve: CYD2 screen + base controls + optional onStart.
// The logic (generator + exhaustive solver) lives in ep-*.js; views only show it and read the player's input.
import { t, cap, h, G, sfx, tone, hold, blip, pulse, say, wait, speechToken, stopSpeech, later, every, wrong, finish, setMsg, shake, announce,
  mood, gaze, eyeCue, keypad, knob, joystick, keyPair, stick, jackRow, patchBay, shownSeconds, onCleanup } from './core.js';
import * as codebreaker from './ep-codebreaker.js';
import * as liar from './ep-liar.js';
import * as nextinline from './ep-nextinline.js';
import * as jacklogic from './ep-jacklogic.js';
import * as tuning from './ep-tuning.js';
import * as maze from './ep-maze.js';
import * as simon from './ep-simon.js';
import * as safecracker from './ep-safecracker.js';
import * as gazeEp from './ep-gaze.js';
import * as clocklock from './ep-clocklock.js';
import * as lastcut from './ep-lastcut.js';
import * as handshake from './ep-handshake.js';

export const EPS = { codebreaker, liar, nextinline, jacklogic, tuning, maze, simon, safecracker, gaze: gazeEp, clocklock, lastcut, handshake };
export const BATCHES = [['codebreaker', 'liar', 'nextinline'], ['jacklogic', 'tuning', 'maze'], ['simon', 'safecracker', 'gaze'], ['clocklock', 'lastcut', 'handshake']];
const col = (c) => t('colour.' + c);
const rules = (items) => h('ol', { class: 'rules' }, items.map((x) => h('li', {}, x)));

export const VIEWS = {
  codebreaker: {
    time: 90,
    answerText: (p) => p.answer,
    intro: () => [{ text: t('codebreaker.voice') }],
    screen(p) {
      return h('div', {}, h('p', { class: 'panel-label' }, t('codebreaker.panel')),
        h('div', { class: 'log' }, p.guesses.map((g) => h('div', { class: 'line', 'aria-label': `${g.code.split('').join(' ')}: ${t('codebreaker.exactAria', { n: g.exact })}, ${t('codebreaker.misplacedAria', { n: g.misplaced })}` },
          h('span', { 'aria-hidden': 'true' }, g.code),
          h('span', { class: 'pegs', 'aria-hidden': 'true' },
            g.exact + g.misplaced === 0 ? h('span', { class: 'peg none' }, '—') : null,
            Array.from({ length: g.exact }, () => h('span', { class: 'peg x' })),
            Array.from({ length: g.misplaced }, () => h('span', { class: 'peg m' })))))),
        h('p', { class: 'legend' }, t('codebreaker.legend')));
    },
    controls(p) {
      const kp = keypad(3, (code, disp) => { if (codebreaker.check(p, code)) return finish(true); wrong(disp); kp.lock(); });
      return [h('p', { class: 'rule' }, t('codebreaker.rule')), kp.el];
    },
  },

  liar: {
    time: 90,
    answerText: (p) => p.answer,
    stmt: (st) => t('liar.stmt.' + st.kind, { d: st.door }),
    intro(p) { return [{ text: t('liar.voice') }, { text: this.stmt(p.say.L), side: 'L' }, { text: this.stmt(p.say.R), side: 'R' }]; },
    screen(p) {
      return h('div', { class: 'bubbles' },
        h('div', { class: 'bubble', 'data-b': 'L' }, h('b', {}, t('liar.left')), this.stmt(p.say.L)),
        h('div', { class: 'bubble', 'data-b': 'R' }, h('b', {}, t('liar.right')), this.stmt(p.say.R)));
    },
    controls(p) {
      let sel = null;
      const dA = h('div', { class: 'door', 'aria-hidden': 'true' }, 'A'), dB = h('div', { class: 'door', 'aria-hidden': 'true' }, 'B');
      const hint = h('p', { class: 'hint', 'aria-live': 'polite' }, '');
      const pick = (d) => { sfx.key(); sel = d; dA.classList.toggle('sel', d === 'A'); dB.classList.toggle('sel', d === 'B'); hint.textContent = t('liar.selected', { d }); };
      const open = () => {
        if (!sel) return;
        const door = sel === 'A' ? dA : dB;
        if (liar.check(p, sel)) { door.classList.add('open'); return finish(true); }
        door.classList.add('boom'); wrong(door); later(() => door.classList.remove('boom'), 1200);
      };
      return [h('p', { class: 'rule' }, t('liar.rule')), h('p', { class: 'hp' }, t('app.headphones')),
        h('div', { class: 'doors' }, dA, dB), hint,
        joystick(['left', 'right'], (d) => pick(d === 'left' ? 'A' : 'B'), open)];
    },
  },

  nextinline: {
    time: 90,
    answerText: (p) => `${p.answer.count} × ${col(p.answer.colour)}`,
    intro: () => [{ text: t('nextinline.voice') }],
    bar(n, count, colour, target = false) {
      return h('div', { class: 'bar' + (target ? ' target' : ''), 'aria-label': `${t('nextinline.bar', { n })}: ${count} ${col(colour)}` },
        h('span', { class: 'lbl', 'aria-hidden': 'true' }, `B${n}`),
        Array.from({ length: nextinline.LEDS }, (_, i) => h('span', { class: `led c-${colour}${i < count ? ' on' : ''}`, 'aria-hidden': 'true' })));
    },
    screen(p) {
      return h('div', {}, h('p', { class: 'panel-label' }, t('nextinline.title')), h('div', { class: 'bars', id: 'bars' },
        p.bars.map((b, i) => this.bar(i + 1, b.count, b.colour)), this.bar(5, 0, 'red', true)));
    },
    controls(p) {
      const cols = nextinline.COLOURS; let n = 0, c = 0;
      const show = () => {
        k1.val.textContent = String(n); k2.val.textContent = col(cols[c]); k2.val.className = 'val c-' + cols[c];
        document.getElementById('bars').lastChild.replaceWith(this.bar(5, n, cols[c], true));
      };
      const lock = (el) => { if (nextinline.check(p, { count: n, colour: cols[c] })) return finish(true); wrong(el); };
      const k1 = knob(t('nextinline.e1'), (d) => { n = (n + d + 9) % 9; show(); }, lock);
      const k2 = knob(t('nextinline.e2'), (d) => { c = (c + d + cols.length) % cols.length; show(); }, lock);
      setTimeout(show);
      return [h('p', { class: 'rule' }, t('nextinline.rule')), h('div', { class: 'knobs' }, k1.el, k2.el)];
    },
  },

  jacklogic: {
    time: 120,
    answerText: (p) => p.answer.map((c) => col(jacklogic.COLOURS[c])).join(' · '),
    intro: () => [{ text: t('jacklogic.voice') }],
    clue(c) {
      const C = (i) => col(jacklogic.COLOURS[i]);
      return cap(t('jacklogic.rule.' + c.t, { a: C(c.a), b: c.b != null ? C(c.b) : '', c: c.c != null ? C(c.c) : '', j: c.j != null ? c.j + 1 : '' }));
    },
    screen(p) { return h('div', {}, h('p', { class: 'panel-label' }, t('jacklogic.panel')), rules(p.clues.map((c) => this.clue(c)))); },
    controls(p) {
      const colours = jacklogic.COLOURS;
      const refresh = () => {
        const pl = bay.plugged;
        for (let j = 0; j < 5; j++) { const c = pl.indexOf(j); bay.row.setBar(j, c >= 0 ? 8 : 0, c >= 0 ? colours[c] : 'red'); }
        if (pl.every((j) => j != null)) {
          const arr = [0, 1, 2, 3, 4].map((j) => pl.indexOf(j));
          if (jacklogic.check(p, arr)) return finish(true);
          wrong(bay.el);
        }
      };
      const bay = patchBay(colours, {
        onPort: (c) => { sfx.key(); const pl = bay.plugged; if (bay.sel === c) { bay.sel = null; if (pl[c] != null) { pl[c] = null; bay.plugged = pl; refresh(); } } else bay.sel = c; },
        onJack: (j) => {
          sfx.key(); const pl = bay.plugged, here = pl.indexOf(j);
          if (bay.sel == null) { if (here >= 0) { pl[here] = null; bay.plugged = pl; refresh(); } return; }
          const c = bay.sel; if (here >= 0 && here !== c) pl[here] = pl[c];   // swap: the other cable goes where this one was (or home)
          pl[c] = j; bay.sel = null; bay.plugged = pl; refresh();
        },
      });
      G.bay = bay;
      setTimeout(() => { bay.draw(); refresh(); });
      return [h('p', { class: 'rule' }, t('jacklogic.rule')), bay.el];
    },
  },

  tuning: {
    time: 90,
    answerText: (p) => t('tuning.answer', { n: p.answer + 1 }),
    intro: () => [{ text: t('tuning.voice') }],
    screen() { return h('div', { class: 'tun' }, h('p', { class: 'panel-label' }, t('tuning.panel')), h('p', {}, t('tuning.screen'))); },
    controls(p) {
      let i = p.start, ref = null, me = null;
      const k = knob(t('tuning.e4'), (d) => { i = Math.max(0, Math.min(tuning.DETENTS - 1, i + d)); show(); }, (el) => { if (tuning.check(p, i)) return finish(true); wrong(el); });
      const show = () => { k.val.textContent = t('tuning.detent', { n: i + 1, of: tuning.DETENTS }); if (me) me.set(tuning.freq(i)); };
      this.start = () => { ref = hold('L', p.ref); me = hold('R', tuning.freq(i)); pulse('L', true); pulse('R', true); onCleanup(() => pulse(null, false)); };
      show();
      return [h('p', { class: 'rule' }, t('tuning.rule')), h('p', { class: 'hp' }, t('tuning.headphones')), h('div', { class: 'knobs one' }, k.el)];
    },
    onStart() { this.start(); },
  },

  maze: {
    time: 120,
    answerText: (p) => t('maze.answer', { n: p.answer.length - 1 }),
    intro: () => [{ text: t('maze.voice') }],
    screen(p) {
      const cells = [];
      for (let c = 0; c < maze.W * maze.H; c++) {
        const o = p.open[c]; const cls = ['cell'];
        if (!(o & 1)) cls.push('w-up'); if (!(o & 2)) cls.push('w-right'); if (!(o & 4)) cls.push('w-down'); if (!(o & 8)) cls.push('w-left');
        if (c === p.exit) cls.push('exit');
        cells.push(h('div', { class: cls.join(' '), 'data-c': c }));
      }
      return h('div', {}, h('p', { class: 'panel-label' }, t('maze.panel')), h('div', { class: 'maze show', id: 'maze', role: 'img', 'aria-label': t('maze.aria') }, cells));
    },
    controls(p) {
      let at = p.start;
      const grid = () => document.getElementById('maze');
      const cell = (c) => grid().children[c];
      const place = () => { [...grid().children].forEach((e) => e.classList.remove('me')); cell(at).classList.add('me', 'seen'); };
      const move = (d) => {
        const n = maze.canMove(p, at, d);
        if (n < 0) {   // bump: flash that wall, side walls on that side only
          const e = cell(at); e.classList.add('f-' + d); setTimeout(() => e.classList.remove('f-' + d), 700);
          if (d === 'left') { tone('L', 140, 0.12, 'square', 0.2); blip('L', 250); }
          else if (d === 'right') { tone('R', 140, 0.12, 'square', 0.2); blip('R', 250); }
          else tone(null, d === 'up' ? 900 : 220, 0.08, 'square', 0.12);
          return;
        }
        sfx.key(); at = n; place();
        if (at === p.exit) finish(true);
      };
      const flash = () => { grid().classList.add('show'); wrong(null, 5, 'maze.flashCost'); later(() => grid().classList.remove('show'), 1500); };
      this.go = () => { setTimeout(place); later(() => { grid().classList.remove('show'); setMsg(t('maze.dark')); }, 3000); };
      setTimeout(place);
      return [h('p', { class: 'rule' }, t('maze.rule')), joystick(['up', 'left', 'right', 'down'], move, flash)];
    },
    onStart() { this.go(); },
  },

  simon: {
    time: 120, noMood: true,
    answerText: (p) => p.answer.map((s) => s.map((x) => x + 1).join('-')).join(' / '),
    intro: () => [{ text: t('simon.voice') }],
    COL: ['red', 'green', 'blue', 'yellow', 'purple'],
    screen() { return h('div', {}, h('p', { class: 'panel-label' }, t('simon.panel')), h('p', { id: 'simon-st', class: 'big' }, ''), h('p', { class: 'legend' }, t('simon.legend'))); },
    controls(p) {
      let r = 0, k = 0, input = false;
      const row = jackRow({ onJack: (j) => {
        if (!input) return;
        flash(j);
        if (simon.expected(p.rounds[r])[k] !== j) { input = false; wrong(row.el); later(() => play(), 1300); return; }
        k++;
        if (k === p.rounds[r].seq.length) { input = false; r++; if (r === p.rounds.length) return finish(true); later(() => play(), 900); }
      } });
      const flash = (j) => { row.setBar(j, 8, this.COL[j]); sfx.note(j); setTimeout(() => row.setBar(j, 0, 'red'), 380); };
      const st = (x) => { const e = document.getElementById('simon-st'); if (e) e.textContent = x; };
      const play = async () => {
        input = false; k = 0; const round = p.rounds[r];
        eyeCue(round.eye); st(t('simon.round', { r: r + 1, of: p.rounds.length }));
        announce(t('simon.eye.' + round.eye));
        await wait(900);
        for (const j of round.seq) { if (G.done) return; flash(j); await wait(650); }
        if (G.done) return;
        st(t('simon.yourTurn', { r: r + 1, of: p.rounds.length })); input = true;
      };
      this.play = play; this.replay = () => { if (input || k === 0) play(); };
      return [h('p', { class: 'rule' }, t('simon.rule')), row.el];
    },
    onStart() { later(() => this.play(), 600); },
  },

  safecracker: {
    time: 120,
    answerText: (p) => p.target.map((x) => x + 1).join(' · '),
    intro: () => [{ text: t('safecracker.voice') }],
    screen() { return h('div', {}, h('p', { class: 'panel-label' }, t('safecracker.panel')), h('p', { class: 'big', id: 'listens' }), h('p', { class: 'legend' }, t('safecracker.legend'))); },
    controls(p) {
      const v = p.start.slice(); let listens = safecracker.BUDGET; const open = [false, false, false];
      const showL = () => { const e = document.getElementById('listens'); if (e) e.textContent = t('safecracker.listens', { n: listens }); };
      const dials = [0, 1, 2].map((d) => {
        const k = knob(t('safecracker.dial', { n: d + 1 }), (x) => { v[d] = (v[d] + x + safecracker.DETENTS) % safecracker.DETENTS; show(d); }, (el) => {
          if (listens <= 0) return;
          listens--; showL();
          const f = safecracker.feedback(p, d, v[d]);
          if (f === 'L') { [0, 1, 2].forEach((i) => setTimeout(() => tone('L', 1700, 0.03, 'square', 0.14), i * 90)); blip('L'); }
          else if (f === 'R') { [0, 1, 2].forEach((i) => setTimeout(() => tone('R', 1700, 0.03, 'square', 0.14), i * 90)); blip('R'); }
          else { tone(null, 880, 0.25, 'triangle', 0.18); blip(null, 500); open[d] = true; el.classList.add('done'); }
          if (open.every(Boolean)) { const c = safecracker.code(v); if (safecracker.check(p, c)) return finish(true); }
          if (listens === 0) later(() => finish(false, t('safecracker.out')), 600);
        });
        return k;
      });
      const show = (d) => { dials[d].val.textContent = String(v[d] + 1); dials[d].val.style.setProperty('--rot', `${(v[d] / safecracker.DETENTS) * 360}deg`); };
      [0, 1, 2].forEach(show); setTimeout(showL);
      return [h('p', { class: 'rule' }, t('safecracker.rule')), h('p', { class: 'hp' }, t('safecracker.hp')), h('div', { class: 'knobs three' }, dials.map((d) => d.el))];
    },
  },

  gaze: {
    time: 90,
    answerText: (p) => p.answer,
    intro(p) {
      const lines = [{ text: t('gaze.voice') }, { text: t('gaze.claimL'), side: 'L' }, { text: t('gaze.claimR'), side: 'R' }, { act: () => gaze(p.gaze), pause: 900 }];
      for (let i = 0; i < gazeEp.LEN; i++) lines.push({ text: p.left[i], side: 'L' }, { text: p.right[i], side: 'R' });
      return lines;
    },
    screen() { return h('div', {}, h('p', { class: 'panel-label' }, t('gaze.panel')), h('p', {}, t('gaze.screen'))); },
    controls(p) {
      const kp = keypad(4, (code, disp) => { if (gazeEp.check(p, code)) return finish(true); wrong(disp); kp.lock(); });
      return [h('p', { class: 'rule' }, t('gaze.rule')), h('p', { class: 'hp' }, t('gaze.hp')), kp.el];
    },
  },

  clocklock: {
    time: 90,
    answerText: (p) => String(p.answer),
    intro: () => [{ text: t('clocklock.voice') }],
    screen() { return h('div', {}, h('p', { class: 'panel-label' }, t('clocklock.panel')), h('p', {}, t('clocklock.screen'))); },
    controls(p) {
      const row = jackRow({ sockets: false });
      p.bars.forEach((b, j) => row.setBar(j, b.count, b.colour));
      const keys = keyPair(() => {
        const d = shownSeconds() % 10;
        if (clocklock.check(p, d)) return finish(true);
        wrong(keys.el);
      });
      return [h('p', { class: 'rule' }, t('clocklock.rule')), row.el, keys.el];
    },
  },

  lastcut: {
    time: 90,
    answerText: (p) => t('lastcut.answer', { n: p.answer.jack + 1, c: col(lastcut.COLOURS[p.arr[p.answer.jack]]) }),
    clue: (c) => t('lastcut.clue.' + c.t, { c: c.c != null ? col(lastcut.COLOURS[c.c]) : '' }),
    intro(p) { return [{ text: t('lastcut.voice') }, ...p.clues.map((c, i) => ({ text: this.clue(c), side: p.sides[i], b: 'c' + i }))]; },
    screen(p) {
      return h('div', { class: 'bubbles three' }, p.clues.map((c, i) => h('div', { class: 'bubble', 'data-b': 'c' + i }, h('b', {}, t(p.sides[i] === 'L' ? 'liar.left' : 'liar.right')), this.clue(c))));
    },
    controls(p) {
      let level = lastcut.LEDS, draining = false;
      const colours = lastcut.COLOURS;
      const home = colours.map((_, c) => p.arr.indexOf(c));            // cable c sits in jack home[c]
      const bars = () => { const pl = bay.plugged; for (let j = 0; j < 5; j++) { const c = pl.indexOf(j); bay.row.setBar(j, c >= 0 ? level : 0, c >= 0 ? colours[c] : 'red'); } };
      const bay = patchBay(colours, { onJack: (j) => {
        const pl = bay.plugged, c = pl.indexOf(j); if (c < 0) return;
        sfx.key(); pl[c] = null; bay.plugged = pl; bars();
        const when = level <= lastcut.WINDOW ? 'window' : 'early';
        if (lastcut.check(p, { jack: j, when })) return finish(true);
        wrong(bay.el, 10, j === p.answer.jack ? 'lastcut.early' : 'app.wrong');
        later(() => { const q = bay.plugged; q[c] = j; bay.plugged = q; bars(); }, 900);
      } });
      bay.plugged = home;
      this.go = () => { draining = true; every(() => { level = level > 0 ? level - 1 : lastcut.LEDS; if (level === lastcut.LEDS) tone(null, 520, 0.1, 'triangle', 0.1); else if (level <= lastcut.WINDOW) tone(null, 1100, 0.05, 'square', 0.08); bars(); }, 1250); };
      setTimeout(() => { bay.draw(); bars(); });
      return [h('p', { class: 'rule' }, t('lastcut.rule')), bay.el];
    },
    onStart() { this.go(); },
  },

  handshake: {
    time: 90,
    answerText: (p) => p.answer.map((a) => t('handshake.short.' + a)).join(' → '),
    clue(c) { const A = (x) => t('handshake.act.' + x); return cap(t('handshake.clue.' + c.t, { a: A(c.a), b: c.b ? A(c.b) : '' })); },
    intro: () => [{ text: t('handshake.voice') }],
    screen(p) { return h('div', {}, h('p', { class: 'panel-label' }, t('handshake.panel')), rules(p.clues.map((c) => this.clue(c)))); },
    controls(p) {
      let step = 0;
      const bay = patchBay(['purple'], { onJack: (j) => { const pl = bay.plugged; if (pl[0] !== j) return; pl[0] = null; bay.plugged = pl; act('cable'); } });
      bay.plugged = [4];
      const progress = () => { for (let j = 0; j < 4; j++) bay.row.setBar(j, j < step ? 8 : 0, 'green'); bay.row.setBar(4, bay.plugged[0] === 4 ? 3 : 0, 'purple'); };
      const reset = () => { step = 0; keys.reset(); knobE5.el.classList.remove('done'); tx.classList.remove('on'); bay.plugged = [4]; progress(); };
      const act = (a) => {
        if (G.done) return;
        if (p.answer[step] !== a) { wrong(document.querySelector('.base')); later(reset, 400); return; }
        sfx.good(); step++; progress();
        if (a === 'knob') knobE5.el.classList.add('done'); if (a === 'transmit') tx.classList.add('on');
        if (step === 4) finish(true);
      };
      const keys = keyPair(() => act('keys'));
      const knobE5 = knob(t('handshake.e5'), () => {}, () => act('knob'), { turn: false });
      const tx = h('button', { class: 'lever', type: 'button', 'aria-label': t('handshake.transmitAria'), onclick: () => act('transmit') }, h('span', {}, 'TRANSMIT'));
      setTimeout(() => { bay.draw(); progress(); });
      return [h('p', { class: 'rule' }, t('handshake.rule')), bay.el, h('div', { class: 'hs-row' }, keys.el, knobE5.el, tx)];
    },
  },
};
