"""Afterglow's original soundtrack, composed and synthesised from scratch (no samples).
Usage: python tools/make-music.py <output folder>   (needs numpy, scipy and ffmpeg)
Each piece is rendered as a circle, so echoes run over the loop point. The file has
0.25 s of the loop's end before it and 0.25 s of its start after it; the game loops the middle."""
import sys, subprocess, numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt
from scipy.io import wavfile
SR = 44100; rng = np.random.default_rng(11)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

def saw(f, n, ph=0.0):
    dt = f / SR; p = (ph + dt * np.arange(n)) % 1; y = 2 * p - 1
    a = p < dt; t = p[a] / dt; y[a] -= t + t - t * t - 1
    b = p > 1 - dt; t = (p[b] - 1) / dt; y[b] -= t * t + t + t + 1
    return y
def filt(x, kind, fc, order=2):
    return sosfilt(butter(order, np.clip(np.array(fc) / (SR / 2), 1e-4, .98), kind, output='sos'), x, axis=-1)
def sweep(x, fc, q=.8, block=128):
    """Resonant low-pass whose cutoff follows the array fc."""
    y = np.empty_like(x); z = np.zeros((1, 2))
    for i in range(0, len(x), block):
        w = 2 * np.pi * min(fc[i], SR * .45) / SR; al = np.sin(w) / (2 * q); c = np.cos(w); a0 = 1 + al
        sos = np.array([[(1 - c) / 2 / a0, (1 - c) / a0, (1 - c) / 2 / a0, 1, -2 * c / a0, (1 - al) / a0]])
        y[i:i + block], z = sosfilt(sos, x[i:i + block], zi=z)
    return y
def adsr(n, a, d, s, r):
    t = np.arange(n) / SR; T = n / SR
    e = np.minimum(1, t / a) * (s + (1 - s) * np.exp(-np.maximum(0, t - a) / d))
    return e * np.clip((T - t) / r, 0, 1)

class Song:
    def __init__(s, bpm, bars):
        s.step = 60 / bpm / 4; s.n = int(round(bars * 16 * s.step * SR)); s.bars = bars; s.bus = {}
    def at(s, st): return int(round(st * s.step * SR))
    def add(s, bus, st, x, g=1.0, pan=0.0):
        b = s.bus.setdefault(bus, np.zeros((2, s.n))); x = np.atleast_2d(x) * g
        if x.shape[0] == 1: x = np.vstack([x * np.sqrt((1 - pan) / 2), x * np.sqrt((1 + pan) / 2)]) * 1.414
        i = s.at(st) % s.n; m = min(x.shape[1], s.n); k = min(m, s.n - i); b[:, i:i + k] += x[:, :k]
        if k < m: b[:, :m - k] += x[:, k:m]
    def reverb(s, x, sec=2.2, dark=5200, pre=.02):
        n = int(sec * SR); ir = np.zeros((2, s.n)); m = min(n, s.n - 2000); p = int(pre * SR)
        ir[:, p:p + m] = rng.normal(size=(2, m)) * np.exp(-np.arange(m) / SR * 6.9 / sec)
        ir = filt(filt(ir, 'low', dark, 1), 'high', 260, 1); ir /= np.sqrt((ir ** 2).sum(1, keepdims=True))
        return np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(ir), s.n)
    def delay(s, x, steps=3, fb=.42, reps=5, lp=4200):
        y = np.zeros_like(x); d = s.at(steps); w = x
        for k in range(1, reps + 1):
            w = filt(w[::-1], 'low', lp, 1) * fb; y += np.roll(w, d * k, axis=1)
        return y
    def pump(s, hits, depth=.75, rel=.2):
        e = np.ones(s.n); n = int(rel * SR); c = 1 - depth * (1 - np.linspace(0, 1, n) ** 1.6)
        for h in hits:
            i = s.at(h) % s.n; k = min(n, s.n - i); e[i:i + k] = np.minimum(e[i:i + k], c[:k])
        return e

# ---- drums
def kick(punch=1.0, f0=47, dur=.36):
    t = np.arange(int(dur * SR)) / SR; f = f0 + 125 * np.exp(-t * 42) + 420 * np.exp(-t * 260)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 8.5) * np.clip((dur - t) / .05, 0, 1)
    c = filt(rng.normal(size=len(t)), 'high', 2500) * np.exp(-t * 320) * .35
    return np.tanh((x * 1.7 + c) * punch)
def snare(dur=.26, tone=196, bright=1.0):
    t = np.arange(int(dur * SR)) / SR; body = (np.sin(2 * np.pi * tone * t * (1 + .5 * np.exp(-t * 70))) + .5 * np.sin(2 * np.pi * tone * 1.62 * t)) * np.exp(-t * 26)
    nz = filt(rng.normal(size=(2, len(t))), 'band', [1300, 11500]) * np.exp(-t * 17) * bright
    return np.tanh(np.vstack([body, body]) * .85 + nz * .75)
def clap(dur=.3):
    t = np.arange(int(dur * SR)) / SR; e = sum(np.where(t >= d, np.exp(-(t - d) * 210), 0) for d in (0, .011, .021)) + np.where(t >= .03, np.exp(-(t - .03) * 17), 0) * .7
    return filt(rng.normal(size=(2, len(t))), 'band', [900, 7800]) * e * .8
def hat(open_=False):
    d = .26 if open_ else .055; t = np.arange(int(d * SR)) / SR
    m = sum(np.sign(np.sin(2 * np.pi * f * t)) for f in (3170, 4210, 5430, 6790, 8120)) * .12
    return filt(m + rng.normal(size=len(t)) * .7, 'high', 7600, 4) * np.exp(-t * (13 if open_ else 75)) * np.clip((d - t) / .01, 0, 1)
def crash(dur=2.4):
    t = np.arange(int(dur * SR)) / SR; return filt(rng.normal(size=(2, len(t))), 'high', 3800, 2) * np.exp(-t * 2.3) * np.clip((dur - t) / .2, 0, 1)
def riser(sec):
    n = int(sec * SR); u = np.linspace(0, 1, n); x = np.vstack([sweep(rng.normal(size=n), 300 * 30 ** u, 2.2) for _ in 'ab']); return x * u ** 1.8

# ---- instruments
def supersaw(notes, dur, cut0=5200, cut1=5200, a=.006, d=.4, s=.8, r=.05, det=.0062):
    n = int(dur * SR); y = np.zeros((2, n))
    for m in notes:
        for k, o in enumerate(np.linspace(-1, 1, 7)):
            v = saw(hz(m) * (1 + det * o), n, rng.random()); p = o * .8 * (-1) ** k; y[0] += v * np.sqrt((1 - p) / 2); y[1] += v * np.sqrt((1 + p) / 2)
    e = adsr(n, a, d, s, r); fc = cut1 + (cut0 - cut1) * np.exp(-np.arange(n) / SR / .16)
    return np.vstack([sweep(c, fc, .85) for c in y]) * e / (2.6 * np.sqrt(len(notes)))
def pluck(m, dur=.34, bright=1.0):
    n = int(dur * SR); t = np.arange(n) / SR; f = hz(m)
    x = np.sin(2 * np.pi * f * t + 2.6 * bright * np.exp(-t * 17) * np.sin(2 * np.pi * 2 * f * t)) + .5 * saw(f * 1.003, n) * np.exp(-t * 22)
    return x * np.exp(-t * 9.5) * np.minimum(1, t / .002) * np.clip((dur - t) / .02, 0, 1) * .6
def bass(m, dur, cut=950, grit=1.7):
    n = int(dur * SR); t = np.arange(n) / SR; f = hz(m); x = saw(f, n) * .55 + saw(f * 1.006, n, .3) * .45
    x = sweep(x, 170 + cut * np.exp(-t * 13), 1.5); return np.tanh((x + .75 * np.sin(2 * np.pi * f * t)) * grit) * adsr(n, .003, .3, .75, .018) * .62
def reese(m, dur, lo=280, hi=1500, rate=0.0, ph=0.0):
    n = int(dur * SR); t = np.arange(n) / SR; f = hz(m); lfo = .5 - .5 * np.cos(2 * np.pi * (rate * t + ph)); fc = lo + (hi - lo) * lfo ** 2
    c = [sweep(np.tanh(sum(saw(f * 2 * (1 + d), n, rng.random()) for d in ds) * .8), fc, 1.6) for ds in ((-.009, .004, .012), (-.012, -.003, .008))]
    sub = np.sin(2 * np.pi * f * t); return (filt(np.vstack(c), 'high', 110) * .62 + np.vstack([sub, sub]) * .62) * adsr(n, .006, 1, .95, .03)
def lead(m, dur, prev=None):
    n = int(dur * SR); t = np.arange(n) / SR; vib = 1 + .0045 * np.sin(2 * np.pi * 5.4 * t) * np.clip((t - .16) / .2, 0, 1); f = hz(m) * vib
    if prev: f = f * (hz(prev) / hz(m)) ** np.exp(-t * 48)
    p = np.cumsum(f) / SR; x = sum((2 * ((p * (1 + d) + q) % 1) - 1) for d, q in ((0, 0), (.004, .3), (-.004, .6))) / 3 + .4 * np.sign(np.sin(2 * np.pi * p))
    return filt(sweep(x, 1500 + 3200 * np.exp(-t * 5), 1.1), 'low', 9000) * adsr(n, .006, .5, .75, .05) * .6

def finish(s, mix, out, name):
    mix = np.hstack([mix[:, -SR:], mix, mix[:, :SR]]); mix = filt(mix, 'high', 28)
    lo = filt(mix, 'low', 130, 1); mono = lo.mean(0); mix = mix - lo + mono * .6       # lean, centred bass and forward mids: phone speakers
    mix += .75 * filt(mix, 'band', [750, 6500], 1) + .22 * filt(mix, 'high', 5200, 1)
    mix /= np.sqrt((mix ** 2).mean()) / .2; mix = np.tanh(mix * 1.02) / np.tanh(1.02 * 2.2)
    mix *= .89 / np.abs(mix).max(); q = SR // 4; mix = mix[:, SR - q:SR + s.n + q]
    wavfile.write(f'/tmp/{name}.wav', SR, (mix.T * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'/tmp/{name}.wav', '-c:a', 'libmp3lame', '-b:a', '112k', '-map_metadata', '-1', f'{out}/{name}.mp3'], check=True)
    print(name, 'loop seconds', s.n / SR)

def whiteout(out):
    """Race track 1: bright, driving electro in A minor, 128 beats a minute."""
    s = Song(128, 48); prog = [(57, 60, 64, 69), (53, 60, 65, 69), (55, 60, 64, 67), (55, 59, 62, 67)]; roots = [33, 29, 36, 31]
    prog2 = [(57, 60, 64, 69), (53, 60, 65, 69), (57, 62, 65, 69), (56, 59, 64, 68)]; roots2 = [33, 29, 38, 28]
    tune = [[(0, 76, 3), (3, 74, 3), (6, 72, 2), (8, 69, 4), (12, 72, 2), (14, 74, 2)], [(0, 72, 3), (3, 69, 3), (6, 65, 2), (8, 69, 6), (14, 71, 2)], [(0, 72, 3), (3, 71, 3), (6, 67, 2), (8, 76, 4), (12, 74, 2), (14, 72, 2)], [(0, 74, 6), (6, 71, 2), (8, 67, 4), (12, 71, 2), (14, 74, 2)]]
    tune2 = [[(0, 81, 3), (3, 79, 3), (6, 76, 2), (8, 72, 4), (12, 76, 2), (14, 79, 2)], [(0, 77, 3), (3, 76, 3), (6, 72, 2), (8, 69, 4), (12, 72, 2), (14, 76, 2)], [(0, 77, 3), (3, 74, 3), (6, 69, 2), (8, 74, 4), (12, 77, 2), (14, 81, 2)], [(0, 80, 6), (6, 76, 2), (8, 71, 4), (12, 76, 2), (14, 80, 2)]]
    kicks = []; K, C, H, O, X = kick(), clap(), hat(), hat(True), crash()
    for b in range(48):
        t = b * 16; part = 'groove' if b < 8 else 'verse' if b < 16 else 'drop' if b < 24 else 'break' if b < 28 else 'build' if b < 32 else 'drop2'
        alt = (b // 4) % 2; ch = (prog2 if alt else prog)[b % 4]; r = (roots2 if alt else roots)[b % 4]; full = part in ('drop', 'drop2')
        if b in (0, 8, 16, 32, 40): s.add('fx', t, X, .33)
        if part not in ('break', 'build'):
            for q in range(0, 16, 4): kicks.append(t + q); s.add('drum', t + q, K, .95)
            if b % 8 == 7: kicks.append(t + 14); s.add('drum', t + 14, K, .8)
            for q in (4, 12): s.add('drum', t + q, C, .62)
            for q in range(16): s.add('drum', t + q, H, .10 + .13 * (q % 4 == 2) + .05 * rng.random(), .3 * (-1) ** q)
            for q in (2, 6, 10, 14): s.add('drum', t + q, O, .20)
            for q in range(16):
                if q % 4: s.add('bass', t + q, bass(r + (12 if q in (3, 7, 11, 14) else 0), s.step * .92, 1500 if full else 900), .72)
        elif part == 'build':
            p = b - 28
            for q in range(0, 16, [4, 4, 2, 1][p]): s.add('drum', t + q, snare(.16), .16 + .10 * p + .012 * q * (p == 3)); 
            if p < 3:
                for q in range(0, 16, 4): kicks.append(t + q); s.add('drum', t + q, K, .7)
            if p == 0: s.add('fx', t, riser(4 * 16 * s.step), .30)
        arp = [ch[i % 4] + 12 * (1 + (i // 4) % 2) for i in (0, 2, 1, 3, 4, 2, 5, 3, 0, 6, 1, 3, 4, 2, 7, 5)]; g = .30 if part in ('groove', 'verse') else .2 if full else .34
        for q in range(16): s.add('arp', t + q, pluck(arp[q], bright=1.3 if part != 'break' else .7), g * (1 if q % 4 == 0 else .74), .45 * np.sin(q * 1.3))
        if full:
            for q, d in ((0, 3), (3, 3), (6, 4), (10, 3), (13, 3)): s.add('chord', t + q, supersaw([m + 12 for m in ch] + [ch[0]], d * s.step * .94, 7800, 3200), .62)
        elif part in ('break', 'build'):
            c = 1100 if part == 'break' else 1600 + 1500 * (b - 28); s.add('pad', t, supersaw(list(ch) + [ch[1] + 12], 16 * s.step + .3, c, c, .12, 1, 1, .3), .55)
            s.add('bass', t, bass(r, 16 * s.step * .97, 260, 1.1), .5)
        else: s.add('pad', t, supersaw(ch, 16 * s.step + .2, 1500, 1500, .05, 1, 1, .2), .30)
        if part in ('verse', 'drop', 'drop2', 'break'):
            T = (tune2 if alt else tune)[b % 4]; pr = None
            for q, m, d in T:
                if part == 'verse' or part == 'break': s.add('soft', t + q, pluck(m, .7, .9), .5); pr = m
                else: s.add('lead', t + q, lead(m, d * s.step * .96, pr), .66); pr = m
    e = s.pump(kicks, .78, .23); B = s.bus; wet = B['lead'] * .5 + B['soft'] * .8 + B['arp'] * .45 + B['pad'] * .5 + B['chord'] * .3
    mix = B['drum'] * 1.05 + (B['bass'] + B['chord'] + B['pad']) * e + B['arp'] * (.35 + .65 * e) + B['lead'] + B['soft'] + B['fx'] + .55 * s.delay(B['lead'] * .7 + B['soft'] + B['arp'] * .5) + .34 * s.reverb(wet) * (.3 + .7 * e) + .06 * s.reverb(filt(B['drum'], 'high', 500), .7)
    finish(s, mix, out, 'whiteout')

def apex(out):
    """Race track 2: fast, dark drum and bass in F minor, 174 beats a minute."""
    s = Song(174, 64); ch = [(53, 60, 63, 68), (49, 56, 60, 65), (56, 60, 63, 67), (51, 58, 62, 67)]; rt = [29, 25, 32, 27]
    K, S, G, H, O, X = kick(1.2, 52, .24), snare(.24, 205), snare(.1, 230, .8), hat(), hat(True), crash(2)
    tune = [(0, 72, 4), (4, 75, 4), (8, 77, 6), (14, 75, 2), (16, 72, 4), (20, 70, 4), (24, 68, 8), (32, 72, 4), (36, 75, 4), (40, 80, 6), (46, 79, 2), (48, 75, 8), (56, 74, 4), (60, 70, 4)]
    tune = [(q * 2, m, d * 2) for q, m, d in tune]; kicks = []
    for b in range(64):
        t = b * 16; part = 'roll' if b < 16 else 'drop' if b < 32 else 'air' if b < 40 else 'build' if b < 44 else 'drop' if b < 60 else 'out'; c = ch[(b // 2) % 4]; r = rt[(b // 2) % 4]
        if b in (0, 16, 44): s.add('fx', t, X, .4)
        if part not in ('air', 'build'):
            for q in ((0, 10) if b % 4 != 3 else (0, 7, 10)): kicks.append(t + q); s.add('drum', t + q, K, 1)
            for q in (4, 12): kicks.append(t + q); s.add('drum', t + q, S, .92)
            for q in ((7, 9, 15) if b % 2 else (7, 9)): s.add('drum', t + q, G, .20, .2)
            for q in range(16): s.add('drum', t + q, H, .13 + .13 * (q % 2 == 0) + .04 * rng.random(), .35 * (-1) ** q)
            for q in (2, 6, 14): s.add('drum', t + q, O, .17)
            if b % 8 == 7:
                for q in (13, 14, 15): s.add('drum', t + q, S, .35 + .13 * (q - 13))
            if part == 'roll':
                for q, d in ((0, 3), (3, 3), (6, 2), (10, 3), (13, 3)): s.add('bass', t + q, reese(r, d * s.step * .96, 260, 750, 0, .3), .8)
            else:
                for q, d, u, rate in ((0, 3, 0, 3), (3, 1, 12, 0), (4, 4, 0, 5.8), (8, 2, 0, 0), (10, 3, 3 if b % 4 == 3 else 0, 5.8), (13, 3, 7 if b % 2 else 0, 8.7)): s.add('bass', t + q, reese(r + u, d * s.step * .97, 340, 2900, rate, .25), .84)
        else:
            s.add('bass', t, reese(r, 16 * s.step, 170, 260), .42)
            for q in (0, 8) if part == 'air' else (): s.add('drum', t + q, H, .2)
            if part == 'build':
                p = b - 40
                for q in range(0, 16, [4, 2, 2, 1][p]): s.add('drum', t + q, S, .2 + .11 * p + .01 * q)
                if p == 0: s.add('fx', t, riser(64 * s.step), .32)
        for q in range(0, 16, 1 if part in ('drop', 'build') else 2): s.add('arp', t + q, pluck(c[(q * 3 // 2) % 4] + 12 + 12 * (q % 8 > 4), .22), .17 if part == 'drop' else .26, .5 * np.cos(q))
        if b % 2 == 0: s.add('pad', t, supersaw(list(c) + [c[2] + 12], 32 * s.step + .2, 2400, 1500 if part != 'air' else 2600, .05, 1, 1, .2), .62 if part == 'air' else .42)
        if part == 'drop' and b % 4 == 0:
            for q in (0, 22): s.add('chord', t + q, supersaw([m + 12 for m in c], 5 * s.step, 9000, 2500, .003, .2, .4), .5)
        if b % 8 == 0 and part != 'build' and b not in (0, 56):
            pr = None
            for q, m, d in tune: s.add('soft' if part in ('roll', 'air') else 'lead', t + q, pluck(m, .9, .8) if part in ('roll', 'air') else lead(m, d * s.step * .97, pr), .66 if part in ('roll', 'air') else .60); pr = m
    e = s.pump(kicks, .6, .13); B = s.bus; wet = B['lead'] * .6 + B['soft'] + B['arp'] * .5 + B['pad'] * .5 + B['chord'] * .5
    mix = B['drum'] * 1.12 + (B['bass'] * 1.0 + B['pad'] + B['chord']) * e + B['arp'] * (.4 + .6 * e) + B['lead'] + B['soft'] + B['fx'] + .5 * s.delay(B['lead'] * .7 + B['soft'] + B['arp'] * .4 + B['chord'] * .5) + .36 * s.reverb(wet, 2.6) * (.4 + .6 * e) + .07 * s.reverb(filt(B['drum'], 'high', 600), .6)
    finish(s, mix, out, 'apex')

def firstsnow(out):
    """Menu: slow, warm and half-time in A minor, 92 beats a minute."""
    s = Song(92, 24); ch = [(57, 60, 64, 67, 71), (53, 57, 60, 64, 67), (55, 60, 64, 67, 74), (55, 59, 62, 66, 69)]; rt = [33, 29, 36, 31]
    tune = [[(0, 76, 6), (6, 79, 2), (8, 76, 8)], [(4, 72, 4), (8, 74, 4), (12, 76, 4)], [(0, 79, 6), (6, 76, 2), (8, 74, 8)], [(4, 71, 4), (8, 74, 8)]]
    K, C, H = kick(.8, 46), clap(), hat(); kicks = []
    for b in range(24):
        t = b * 16; c = ch[b % 4]; r = rt[b % 4]; s.add('pad', t, supersaw(c, 16 * s.step + .6, 1300, 1300 + 500 * (b >= 8), .25, 2, 1, .6), .62); s.add('bass', t, bass(r, 9.5 * s.step, 260, 1.0), .52); s.add('bass', t + 10, bass(r + (7 if b % 2 else 0), 5.5 * s.step, 260, 1.0), .46)
        for q in range(0, 16, 2): s.add('arp', t + q, pluck(c[(q // 2 * 2) % 5] + 12, .6, .55), .28 if q % 8 == 0 else .2, .5 * np.sin(q))
        if b >= 4:
            for q in (0, 10): kicks.append(t + q); s.add('drum', t + q, K, .62)
            s.add('drum', t + 8, C, .34)
            for q in range(0, 16, 2): s.add('drum', t + q + (.18 if q % 4 else 0), H, .12 + .06 * (q % 4 == 2), .3 * (-1) ** (q // 2))
        if b >= 8:
            for q, m, d in tune[b % 4]: s.add('soft', t + q, pluck(m, 1.2, .6), .52)
    e = s.pump(kicks, .4, .3); B = s.bus
    mix = B['drum'] + B['bass'] * e + B['pad'] * e + B['arp'] + B['soft'] + .7 * s.delay(B['soft'] + B['arp'] * .6, 3, .5, 6, 3200) + .5 * s.reverb(B['soft'] + B['arp'] * .8 + B['pad'] * .5 + filt(B['drum'], 'high', 700) * .2, 3.4)
    finish(s, mix, out, 'firstsnow')

if __name__ == '__main__':
    for f in (whiteout, apex, firstsnow): f(sys.argv[1])
