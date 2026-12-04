#!/usr/bin/env python3
"""Build audio/ for the v0.9 sim from the approved source folders (re-runnable, CPU only).

  python3 tools/build-audio-v09.py [--src /workspace/apps/entite-mallette-case/audio-v09] [--only music|sfx|voices]

music : trim silence (-50 dB), bake a 3 s equal-power loop crossfade into tracks 1-4, normalise to -16 LUFS, mp3 80k.
        stings 5-6: trim, normalise, 25 ms fade-out, no loop.
sfx   : copied as delivered by Voix (28 files; crystal_seal skipped, no crystal hardware).
voices: gain-matched (volume + alimiter) to -18 LUFS integrated, mp3 mono 96k. Dry alts copied the same way.
Writes audio/manifest.json with LUFS before/after, durations, sizes and seam stats.
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'audio'
MUSIC_LUFS, VOICE_LUFS = -16.0, -18.0
XFADE_S, SIL_DB = 3.0, -50.0
SR = 48000

def sh(args, **kw):
    return subprocess.run(args, check=True, capture_output=True, **kw)

def measure(path):
    """integrated LUFS and true peak (dBTP) via ffmpeg ebur128."""
    r = subprocess.run(['ffmpeg', '-nostats', '-hide_banner', '-i', str(path), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                       capture_output=True, text=True)
    s = r.stderr
    tail = s[s.rfind('Summary:'):] if 'Summary:' in s else s
    mi = re.search(r'\bI:\s+(-?[\d.]+|-inf)\s+LUFS', tail)
    mp = re.search(r'Peak:\s+(-?[\d.]+|-inf)\s+dBFS', tail)
    f = lambda m: (float(m.group(1)) if m and m.group(1) != '-inf' else None)
    return f(mi), f(mp)

def duration(path):
    r = sh(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)])
    return float(r.stdout.decode().strip())

def decode(path, ch=2, sr=SR):
    r = sh(['ffmpeg', '-v', 'error', '-i', str(path), '-vn', '-f', 'f32le', '-ac', str(ch), '-ar', str(sr), '-'])
    a = np.frombuffer(r.stdout, dtype=np.float32).reshape(-1, ch)
    return a.copy()

def write_wav(path, a, sr=SR):
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', str(a.shape[1]), '-i', '-', str(path)], stdin=subprocess.PIPE)
    p.communicate(np.ascontiguousarray(a, dtype=np.float32).tobytes())
    assert p.returncode == 0

def encode_mp3(wav, out, kbps, ch, sr, limit=0.89):
    sh(['ffmpeg', '-v', 'error', '-y', '-i', str(wav), '-af', f'alimiter=limit={limit}:attack=5:release=60:level=disabled',
        '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-ac', str(ch), '-ar', str(sr), '-map_metadata', '-1', '-write_xing', '0', str(out)])

def rms_db(x):
    return 20 * np.log10(np.sqrt(np.mean(x.astype(np.float64) ** 2)) + 1e-12)

def trim_silence(a):
    thr = 10 ** (SIL_DB / 20)
    idx = np.where(np.max(np.abs(a), axis=1) > thr)[0]
    return (int(idx[0]), int(idx[-1]) + 1) if len(idx) else (0, len(a))

MUSIC = [
    # key, source, loop
    ('m1-briefing-menu', '01-briefing-menu.mp3', True),
    ('m2-acte1', '02-acte1-tension-basse.mp3', True),
    ('m3-acte2', '03-acte2-montee.mp3', True),
    ('m4-acte3-countdown', '04-acte3-urgence-compte-a-rebours.mp3', True),
    ('m5-sting-win', '05-sting-victoire.mp3', False),
    ('m6-sting-lose', '06-sting-defaite.mp3', False),
]

SILERO = os.environ.get('SILERO_ONNX', '/tmp/vad/silero_vad/data/silero_vad.onnx')   # pip download silero-vad --no-deps; unzip silero_vad/data/silero_vad.onnx
def vad_probs(path):
    """Silero VAD speech probability per 32 ms frame (16 kHz). Speech scores ~0.8+, instrumental music ~0. A proxy for 'no vocals',
    not a singing detector: a sung vowel can score low, so an ear check is still needed."""
    import onnxruntime as ort
    sess = ort.InferenceSession(SILERO, providers=['CPUExecutionProvider'])
    x = decode(path, 1, 16000)[:, 0]
    state = np.zeros((2, 1, 128), dtype=np.float32); ctx = np.zeros((1, 64), dtype=np.float32); out = []
    for i in range(0, len(x) - 511, 512):
        chunk = x[i:i + 512][None, :]
        o, state = sess.run(None, {'input': np.concatenate([ctx, chunk], axis=1), 'state': state, 'sr': np.array(16000, dtype=np.int64)})
        ctx = chunk[:, -64:]; out.append(float(o[0][0]))
    return np.array(out)

def vad_summary(path):
    if not os.path.exists(SILERO): return None
    pr = vad_probs(path); hot = np.where(pr > 0.5)[0]
    spans = []
    for i in hot:
        t = round(i * 512 / 16000, 2)
        if spans and t - spans[-1][1] <= 0.2: spans[-1][1] = t
        else: spans.append([t, t])
    return dict(frames=int(len(pr)), fracGt05=round(float((pr > 0.5).mean()), 4), max=round(float(pr.max()), 2), hotSpansS=spans[:10])

def build_music(src, manifest):
    d = OUT / 'music'; d.mkdir(parents=True, exist_ok=True)
    rows = []
    for key, fn, loop in MUSIC:
        sp = Path(src) / 'musique' / fn
        li, tp = measure(sp)
        a = decode(sp)
        i0, i1 = trim_silence(a)
        trimmed = a[i0:i1]
        row = dict(key=key, source=fn, loop=loop, srcLufs=li, srcTpDb=tp, srcDur=round(len(a) / SR, 2), trimStart=round(i0 / SR, 2), trimEnd=round(i1 / SR, 2),
                   vad=vad_summary(sp))
        if loop:
            X = int(XFADE_S * SR); L = len(trimmed)
            t = np.linspace(0, np.pi / 2, X, dtype=np.float32)[:, None]
            xf = trimmed[L - X:L] * np.cos(t) + trimmed[0:X] * np.sin(t)
            out = np.concatenate([trimmed[X:L - X], xf], axis=0)
            # seam stats: level just before vs after the loop point, and slope continuity
            w = int(0.25 * SR)
            before, after = out[-w:], out[:w]
            row['seamRmsStepDb'] = round(float(rms_db(after) - rms_db(before)), 2)
            row['seamSampleStep'] = round(float(np.abs(out[0] - out[-1]).max()), 4)
            row['xfadeS'] = XFADE_S
            row['loopLenS'] = round(len(out) / SR, 2)
        else:
            out = trimmed.copy()
            f = int(0.025 * SR); out[-f:] *= np.linspace(1, 0, f, dtype=np.float32)[:, None]
        with tempfile.TemporaryDirectory() as td:
            w0 = Path(td) / 'a.wav'; write_wav(w0, out)
            cur, _ = measure(w0)
            gain = MUSIC_LUFS - cur
            write_wav(w0, out * (10 ** (gain / 20)))
            dst = d / f'{key}.mp3'
            encode_mp3(w0, dst, 80, 2, SR)
            fl, ftp = measure(dst)
            if fl is not None and abs(fl - MUSIC_LUFS) > 0.25:      # limiter or codec shaved it: one correction pass
                gain += MUSIC_LUFS - fl
                write_wav(w0, out * (10 ** (gain / 20))); encode_mp3(w0, dst, 80, 2, SR); fl, ftp = measure(dst)
        row.update(file=f'audio/music/{key}.mp3', lufs=fl, tpDb=ftp, gainDb=round(gain, 2), bytes=dst.stat().st_size, dur=round(duration(dst), 2))
        rows.append(row); print('music', key, 'before', li, 'after', fl, 'tp', ftp, 'MB', round(row['bytes'] / 1e6, 2), 'seam', row.get('seamRmsStepDb'))
    manifest['music'] = rows

SFX_SKIP = {'crystal_seal'}
def build_sfx(src, manifest):
    d = OUT / 'sfx'; d.mkdir(parents=True, exist_ok=True)
    rows = []
    for p in sorted((Path(src) / 'sfx').glob('*.mp3')):
        if p.stem.startswith('_') or p.stem in SFX_SKIP: continue
        shutil.copyfile(p, d / p.name)
        rows.append(dict(name=p.stem, file=f'audio/sfx/{p.name}', bytes=p.stat().st_size, dur=round(duration(p), 3)))
    manifest['sfx'] = rows; manifest['sfxSkipped'] = sorted(SFX_SKIP)
    print('sfx', len(rows))

def one_voice(args):
    p, dst = args
    li, tp = measure(p)
    gain = VOICE_LUFS - li if li is not None else 0.0
    sh(['ffmpeg', '-v', 'error', '-y', '-i', str(p), '-af', f'volume={gain:.2f}dB,alimiter=limit=0.84:attack=3:release=40:level=disabled',
        '-c:a', 'libmp3lame', '-b:a', '96k', '-ac', '1', '-ar', '44100', '-map_metadata', '-1', str(dst)])
    ai, atp = measure(dst)
    return dict(id=p.stem, file=str(dst.relative_to(ROOT)), srcLufs=li, srcTpDb=tp, lufs=ai, tpDb=atp, gainDb=round(gain, 2), bytes=dst.stat().st_size, dur=round(duration(dst), 3))

def build_voices(src, manifest):
    (OUT / 'v').mkdir(parents=True, exist_ok=True); (OUT / 'alt').mkdir(parents=True, exist_ok=True)
    jobs = [(p, OUT / 'v' / p.name) for p in sorted((Path(src) / 'voix-en' / 'v').glob('*.mp3'))]
    jobs += [(p, OUT / 'alt' / p.name) for p in sorted((Path(src) / 'voix-en' / 'alt').glob('*.mp3'))]
    with ThreadPoolExecutor(max_workers=6) as ex: rows = list(ex.map(one_voice, jobs))
    manifest['voices'] = rows
    b = [r['srcLufs'] for r in rows if r['srcLufs'] is not None]; a = [r['lufs'] for r in rows if r['lufs'] is not None]
    print('voices', len(rows), 'src LUFS', min(b), max(b), 'after', min(a), max(a))

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--src', default='/workspace/apps/entite-mallette-case/audio-v09'); ap.add_argument('--only', choices=['music', 'sfx', 'voices'])
    a = ap.parse_args()
    OUT.mkdir(exist_ok=True)
    mf = json.loads((OUT / 'manifest.json').read_text()) if (OUT / 'manifest.json').exists() else {}
    mf.update(targets=dict(musicLufs=MUSIC_LUFS, voiceLufs=VOICE_LUFS, sfx='as delivered (about -16 LUFS padded, peak <= -2 dBFS)'))
    for name, fn in (('music', build_music), ('sfx', build_sfx), ('voices', build_voices)):
        if a.only in (None, name): fn(a.src, mf)
    (OUT / 'manifest.json').write_text(json.dumps(mf, indent=1))
    print('manifest written')
