// tests/v09-fr-voices.mjs : 0.9.5 FR recorded voices (119 files) play in FR, EN files in EN, TTS still works.
// Node: names, presence, ffprobe. Browser: path + caption hold on FR durations.
// usage: node tests/v09-fr-voices.mjs
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import net from 'node:net';
import { FR_VOICE_GAIN, voiceGainFor } from '../js/v09/voice-gain.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); console.log(c ? 'OK ' : 'FAIL', m); };

const lst = JSON.parse(readFileSync(path.join(ROOT, 'docs/voix-fr-lignes-v095.json'), 'utf8'));
const want = new Set();
for (const line of lst.lines) {
  want.add(path.basename(line.file));
  for (const v of line.variants || []) want.add(path.basename(v.file || v));
}
const frDir = path.join(ROOT, 'audio-fr/v');
const enDir = path.join(ROOT, 'audio/v');
const fr = new Set(readdirSync(frDir).filter((f) => f.endsWith('.mp3')));
const en = new Set(readdirSync(enDir).filter((f) => f.endsWith('.mp3')));
ok(want.size === 119 && fr.size === 119, `119 files expected (list ${want.size}, audio-fr/v ${fr.size})`);
ok([...want].every((f) => fr.has(f)), `every list filename exists in audio-fr/v (missing ${[...want].filter((f) => !fr.has(f)).join(',') || 'none'})`);
ok([...fr].every((f) => want.has(f)), `no extra files in audio-fr/v (extra ${[...fr].filter((f) => !want.has(f)).join(',') || 'none'})`);
ok([...fr].every((f) => en.has(f)), 'FR filenames match EN audio/v/ (including value files)');
ok(!existsSync(path.join(ROOT, 'audio-fr/alt')), 'audio-fr/alt is not in the app tree (not shipped)');

let probeFail = 0;
for (const f of [...fr].sort()) {
  try {
    const out = execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', path.join(frDir, f)], { encoding: 'utf8' });
    const d = JSON.parse(out), st = (d.streams || [{}])[0];
    if (st.codec_name !== 'mp3' || Number(st.channels) !== 1 || Number(st.sample_rate) !== 44100) { probeFail++; console.log('FAIL format', f, st.codec_name, st.channels, st.sample_rate); }
  } catch (e) {
    probeFail++;
    const why = e.code === 'ENOENT' ? 'ffprobe not found (install ffmpeg)' : (e.stderr || e.message || e);
    console.log('FAIL ffprobe', f, String(why).trim().split('\n')[0]);
  }
}
ok(probeFail === 0, `all 119 FR files decode with ffprobe (mono 44.1 kHz mp3), fail=${probeFail}`);

const gainKeys = Object.keys(FR_VOICE_GAIN);
ok(gainKeys.length === 17, `in-app FR gain table has 15 quiet + 2 loud files, n=${gainKeys.length}`);
ok(voiceGainFor('../audio-fr/v/j5.h1.mp3') > 1, 'FR path j5.h1 gets a boost');
ok(voiceGainFor('v/j5.h1.mp3') === 1, 'EN path j5.h1 is unchanged (gain 1)');
ok(voiceGainFor('../audio-fr/v/brief.mp3') === 1, 'FR brief (not an outlier) stays at gain 1');
ok(voiceGainFor('../audio-fr/v/j3.intro.mp3') < 1, 'FR path j3.intro is attenuated');
ok(voiceGainFor('../audio-fr/v/j7.h2.mp3') < 1, 'FR path j7.h2 is attenuated');
let peakOk = 0, nBoost = 0, nCut = 0;
for (const [f, e] of Object.entries(FR_VOICE_GAIN)) {
  const onDisk = existsSync(path.join(frDir, f));
  const boost = e.gain > 1 && e.lufsAfter > e.lufs;
  const cut = e.gain < 1 && e.gain > 0 && e.lufsAfter < e.lufs;
  if (!onDisk || !(e.tpAfter < -1) || !(boost || cut)) {
    console.log('FAIL gain row', f, e);
  } else { peakOk++; if (boost) nBoost++; if (cut) nCut++; }
}
ok(peakOk === 17 && nBoost === 15 && nCut === 2, `all 17 gain rows exist on disk, move toward -17.5 LUFS, and keep true peak < -1 dBTP (ok=${peakOk} boost=${nBoost} cut=${nCut})`);

const sw = readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
ok(sw.includes("CACHE = 'entite-mallette-v0.9.5-fr-case2'"), 'SW cache name is entite-mallette-v0.9.5-fr-case2');
ok(/caption\.js/.test(sw), 'SW ASSETS include caption.js');
ok(/voice-gain\.js/.test(sw), 'SW ASSETS include voice-gain.js');

const chromePath = process.env.CI ? undefined : (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const freePort = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const port = await freePort();
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch(chromePath ? { executablePath: chromePath } : {});
const lastIn = (page) => page.evaluate(() => {
  const l = document.querySelector('#live'), i = l && l.querySelector('.cap-in');
  if (!l || l.hidden || !i) return { in: false, text: '', src: window.__case09?.voice?.cur?.src || null, files: window.__case09?.audio?.stats?.files?.slice(-5) || [] };
  const box = l.getBoundingClientRect();
  const range = document.createRange(); range.selectNodeContents(i);
  const rects = [...range.getClientRects()];
  const last = rects[rects.length - 1];
  return { in: !!(last && last.bottom <= box.bottom + 1.5 && last.top >= box.top - 1.5), text: i.textContent, src: window.__case09?.voice?.cur?.src || null, files: window.__case09?.audio?.stats?.files?.slice(-8) || [], fetched: window.__case09?.audio?.stats?.fetched?.slice(-8) || [] };
});

try {
  // FR default plays audio-fr
  {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, reducedMotion: 'no-preference' });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${port}/case09.html?seed=1&debug=1&mute=0&lang=fr`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__case09, null, { timeout: 8000 });
    await page.locator('#stage').click({ position: { x: 20, y: 20 } });
    await page.evaluate(async () => { try { await window.__case09.audio.unlock(); } catch { /* none */ } });
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__case09.voice.say('brief'));
    const t0 = Date.now();
    let firstIn = 0, src = '', files = [];
    while (Date.now() - t0 < 25000) {
      const s = await lastIn(page);
      src = s.src || src; files = s.files || files;
      if (!firstIn && s.in && /Peu importe ce que tu entends/.test(s.text || '')) firstIn = Date.now();
      if (firstIn && Date.now() - firstIn >= 2000) {
        const s2 = await lastIn(page);
        ok(/Peu importe ce que tu entends/.test(s2.text || ''), 'FR brief: caption text still the same 2 s after the last line appeared');
        ok(s2.in, 'FR brief: last line still fully visible 2 s later');
        break;
      }
      await page.waitForTimeout(80);
    }
    ok(!!firstIn, `FR brief: last line became fully visible (src=${src}, waited ${Date.now() - t0} ms)`);
    ok(src === 'file', `FR brief plays a file (src=${src})`);
    const paths = await page.evaluate(() => ({ dir: window.__case09.audio.voiceDir, loaded: window.__case09.audio.loaded, files: window.__case09.audio.stats.files }));
    const blob = `${paths.dir} ${(paths.files || []).join(' ')} ${(paths.loaded || []).join(' ')}`;
    ok(/audio-fr/.test(paths.dir) && (paths.files || []).some((f) => /audio-fr\/.*brief/.test(f)), `FR brief fetched from audio-fr (paths=${blob})`);
    await ctx.close();
  }
  // EN plays audio/v
  {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${port}/case09.html?seed=1&debug=1&mute=0&lang=en`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__case09, null, { timeout: 8000 });
    await page.locator('#stage').click({ position: { x: 20, y: 20 } });
    await page.evaluate(async () => { try { await window.__case09.audio.unlock(); } catch { /* none */ } });
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__case09.voice.say('brief'));
    await page.waitForTimeout(800);
    const s = await lastIn(page);
    const paths = await page.evaluate(() => ({ dir: window.__case09.audio.voiceDir, files: window.__case09.audio.stats.files, loaded: window.__case09.audio.loaded }));
    const blob = `${paths.dir} ${(paths.files || []).join(' ')}`;
    ok(s.src === 'file', `EN brief plays a file (src=${s.src})`);
    ok(paths.dir === 'v/' && (paths.files || []).some((f) => f === 'v/brief.mp3') && !(paths.files || []).some((f) => /audio-fr/.test(f)), `EN brief fetched from audio/v (paths=${blob})`);
    await ctx.close();
  }
  // TTS skips mp3
  {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${port}/case09.html?seed=1&debug=1&mute=0&lang=fr&voix=tts`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__case09, null, { timeout: 8000 });
    await page.locator('#stage').click({ position: { x: 20, y: 20 } });
    await page.evaluate(async () => { try { await window.__case09.audio.unlock(); } catch { /* none */ } });
    await page.waitForTimeout(300);
    const src = await page.evaluate(() => {
      window.__case09.voice.say('j1.intro');
      return window.__case09.voice.cur?.src || 'none';
    });
    const files = await page.evaluate(() => window.__case09.audio.stats.files || []);
    ok(src === 'tts', `?voix=tts uses speech synthesis (src=${src})`);
    ok(!(files || []).some((f) => /j1\.intro/.test(f)), `?voix=tts did not play the mp3 (${(files || []).join(',')})`);
    await page.waitForTimeout(2500);
    const fetched = await page.evaluate(() => window.__case09.audio.stats.fetched || []);
    const voiceHits = fetched.filter((f) => /(^v\/|audio-fr\/)/.test(f));
    ok(voiceHits.length === 0, `?voix=tts did not prefetch voice mp3s (${voiceHits.join(',') || 'none'})`);
    await ctx.close();
  }
  // FR caption hold for twist, j6.after, j10.intro at 412x915
  for (const id of ['twist', 'j6.after', 'j10.intro']) {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, reducedMotion: 'no-preference' });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${port}/case09.html?seed=1&debug=1&mute=0&lang=fr`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__case09, null, { timeout: 8000 });
    await page.locator('#stage').click({ position: { x: 20, y: 20 } });
    await page.evaluate(async () => { try { await window.__case09.audio.unlock(); } catch { /* none */ } });
    await page.waitForTimeout(300);
    await page.evaluate((id) => window.__case09.voice.say(id), id);
    const t0 = Date.now();
    let firstIn = 0, src = '';
    while (Date.now() - t0 < 22000) {
      const s = await lastIn(page);
      src = s.src || src;
      if (!firstIn && s.in && s.text) firstIn = Date.now();
      if (firstIn && Date.now() - firstIn >= 2000) {
        const s2 = await lastIn(page);
        ok(s2.in && s2.text, `${id} FR: last line still fully visible 2 s later (src=${src})`);
        break;
      }
      await page.waitForTimeout(80);
    }
    ok(!!firstIn, `${id} FR: last line became fully visible (src=${src}, waited ${Date.now() - t0} ms)`);
    ok(src === 'file', `${id} FR plays a file (src=${src})`);
    await ctx.close();
  }
} finally { await browser.close(); srv.kill(); }
if (fail.length) { console.error(`\n${fail.length} FAIL`); process.exit(1); }
console.log('\nv09-fr-voices: all checks pass');
