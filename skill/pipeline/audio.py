"""Music, sound effects and voice mixing for obby videos. All synthesized, no downloads.

mix(out_wav, duration, sections, events, voice=None, voice_spans=())
  sections: [(start, end, theme)]  music style per span
  events:   [(t, kind)]            sound effects
  voice:    path to a mono/stereo wav at 24k/44.1k, placed at 0; music ducks under voice_spans
"""
import numpy as np, wave, soundfile as sf, soxr

SR = 44100
mtof = lambda m: 440 * 2 ** ((m - 69) / 12)

MUSIC = {  # bpm, progression [(root, chord)], lead wave, bells
    'lava':  (128, [(57, [69, 72, 76]), (53, [65, 69, 72]), (48, [64, 67, 72]), (55, [67, 71, 74])], 'square', False),
    'ice':   (112, [(48, [72, 76, 79]), (55, [71, 74, 79]), (57, [72, 76, 81]), (53, [72, 77, 81])], 'tri', True),
    'neon':  (124, [(52, [67, 71, 76]), (48, [67, 72, 76]), (55, [67, 71, 74]), (50, [66, 69, 74])], 'saw', False),
    'candy': (136, [(53, [69, 72, 77]), (58, [70, 74, 77]), (48, [67, 72, 76]), (53, [69, 72, 77])], 'square', True),
    'space': (100, [(50, [69, 74, 77]), (46, [70, 74, 77]), (53, [69, 72, 77]), (48, [67, 72, 76])], 'tri', False),
    'xmas':  (120, [(48, [72, 76, 79]), (53, [72, 77, 81]), (55, [71, 74, 79]), (48, [72, 76, 79])], 'square', True),
}

def _t(d): return np.arange(int(d * SR)) / SR
def _env(n, a=0.005, r=0.1):
    t = np.arange(n) / SR; return np.minimum(1, t / a) * np.exp(-t / r)
def _wave(kind, f, t):
    if kind == 'square': return np.sign(np.sin(2 * np.pi * f * t))
    if kind == 'saw': return 2 * ((f * t) % 1) - 1
    return 2 / np.pi * np.arcsin(np.sin(2 * np.pi * f * t))

def music(duration, theme, seed=1):
    bpm, prog, lead, bells = MUSIC.get(theme, MUSIC['lava'])
    rng = np.random.default_rng(seed)
    N = int(duration * SR) + SR; y = np.zeros(N)
    step = 60 / bpm / 2
    def put(sig, at, g):
        i = int(at * SR); j = min(N, i + len(sig))
        if i < N: y[i:j] += g * sig[:j - i]
    arp = [0, 1, 2, 1, 0, 2, 1, 2] if rng.random() > 0.5 else [0, 2, 1, 2, 0, 1, 2, 1]
    for k in range(int(duration / step) + 2):
        at = k * step; bar = (k // 8) % 4; root, chord = prog[bar]
        put(_wave('tri', mtof(root - 12 + (12 if k % 2 else 0)), _t(step * 0.9)) * _env(int(step * 0.9 * SR), 0.003, 0.12), at, 0.30)
        n = chord[arp[k % 8]] + (12 if bar == 3 and k % 8 > 5 else 0)
        s = 0.6 * _wave(lead, mtof(n), _t(step)) + 0.4 * _wave(lead, mtof(n) * 1.005, _t(step))
        put(s * _env(int(step * SR), 0.002, 0.07), at, 0.06 if lead != 'tri' else 0.12)
        if k % 4 == 0:
            tt = _t(0.18); put(np.sin(2 * np.pi * (50 + 120 * np.exp(-tt * 30)) * tt) * np.exp(-tt * 18), at, 0.5)
        if k % 8 == 4:
            put(rng.standard_normal(int(0.15 * SR)) * _env(int(0.15 * SR), 0.001, 0.05), at, 0.2)
        hat = np.diff(rng.standard_normal(int(0.04 * SR)), prepend=0) * _env(int(0.04 * SR), 0.0005, 0.012)
        put(hat, at, 0.05)
        if bells and k % 2 == 0:  # sleigh/glock sparkle
            tt = _t(0.25); put(np.sin(2 * np.pi * mtof(chord[k % 3] + 12) * tt) * np.exp(-tt * 14), at, 0.05)
    return y[:int(duration * SR)]

def sfx(kind, rng):
    t = _t
    if kind == 'step':
        n = int(0.06 * SR); s = np.convolve(rng.standard_normal(n), np.ones(12) / 12, 'same'); return s * _env(n, 0.001, 0.015) * 0.5
    if kind == 'jump':
        tt = t(0.22); f = 300 + 900 * (tt / 0.22) ** 0.7; return np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(len(tt), 0.004, 0.12) * 0.22
    if kind == 'land':
        tt = t(0.16); return (np.sin(2 * np.pi * (70 + 60 * np.exp(-tt * 40)) * tt) * np.exp(-tt * 25) + rng.standard_normal(len(tt)) * np.exp(-tt * 60) * 0.3) * 0.6
    if kind == 'fall':
        tt = t(1.0); f = 900 * np.exp(-tt * 1.6) + 120; return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, tt / 0.02) * (1 - tt) * 0.22
    if kind == 'splash':
        n = int(0.9 * SR); s = rng.standard_normal(n); s = np.convolve(s, np.ones(18) / 18, 'same') * 3
        tt = t(0.9); return (s * np.exp(-tt * 4) + np.sin(2 * np.pi * 60 * tt) * np.exp(-tt * 8)) * 0.45
    if kind == 'respawn':
        tt = t(0.5); f = 400 + 900 * tt / 0.5; return np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(len(tt), 0.01, 0.2) * 0.18
    if kind == 'checkpoint':
        out = np.zeros(int(0.6 * SR))
        for i, m in enumerate([76, 79, 84]):
            s = _wave('square', mtof(m), t(0.25)) * _env(int(0.25 * SR), 0.002, 0.08); a = int(i * 0.09 * SR); out[a:a + len(s)] += s
        return out * 0.13
    if kind == 'win':
        out = np.zeros(int(1.6 * SR)); seq = [(72, .12), (76, .12), (79, .12), (84, .9)]; a = 0
        for m, d in seq:
            s = _wave('square', mtof(m), t(d + 0.3)) * _env(int((d + 0.3) * SR), 0.003, 0.25 if d > .5 else 0.09); i = int(a * SR); out[i:i + len(s)] += s[:len(out) - i]; a += d
        n = int(0.5 * SR); out[:n] += rng.standard_normal(n) * _env(n, 0.001, 0.08) * 2
        return out * 0.2
    if kind == 'glass':
        n = int(0.7 * SR); s = rng.standard_normal(n); s = np.diff(s, prepend=0)
        tt = t(0.7); tones = sum(np.sin(2 * np.pi * f * tt) for f in (2900, 3700, 4600, 5300)) * 0.2
        return (s + tones) * np.exp(-tt * 7) * 0.35
    if kind == 'bonk':
        tt = t(0.3); return np.sin(2 * np.pi * (220 - 120 * tt) * tt) * np.exp(-tt * 12) * 0.6
    if kind == 'whoosh':
        n = int(0.4 * SR); s = np.convolve(rng.standard_normal(n), np.ones(30) / 30, 'same'); return s * np.sin(np.pi * np.arange(n) / n) ** 2 * 0.55
    if kind == 'pop':
        tt = t(0.12); return np.sin(2 * np.pi * (900 - 3000 * tt) * tt) * np.exp(-tt * 30) * 0.25
    if kind == 'boing':
        tt = t(0.5); f = 180 + 500 * tt / 0.5 + 40 * np.sin(2 * np.pi * 18 * tt); return np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(len(tt), 0.003, 0.25) * 0.3
    return np.zeros(1)

def load_voice(path):
    a, sr = sf.read(path, dtype='float32')
    if a.ndim > 1: a = a.mean(1)
    if sr != SR: a = soxr.resample(a, sr, SR)
    return a

def mix(out_wav, duration, sections, events, voice=None, voice_spans=(), seed=1, music_gain=1.0, steps=True):
    N = int(duration * SR); rng = np.random.default_rng(seed)
    mus = np.zeros(N)
    for i, (a, b, th) in enumerate(sections):
        m = music(b - a + 0.4, th, seed + i); ia = int(a * SR); seg = m[:max(0, min(N - ia, len(m)))]
        fade = int(0.3 * SR); seg = seg.copy(); seg[:fade] *= np.linspace(0, 1, fade)[:len(seg[:fade])]
        mus[ia:ia + len(seg)] += seg
    # ducking under the voice
    duck = np.ones(N)
    for a, b in voice_spans:
        ia, ib = max(0, int((a - 0.15) * SR)), min(N, int((b + 0.25) * SR)); duck[ia:ib] = 0.35
    duck = np.convolve(duck, np.ones(2205) / 2205, 'same')
    y = mus * duck * music_gain
    fx = np.zeros(N)
    for t, kind in events:
        if kind == 'step' and not steps: continue
        s = sfx(kind, rng); i = int(t * SR)
        if 0 <= i < N: j = min(N, i + len(s)); fx[i:j] += s[:j - i]
    y += fx * 0.9
    if voice is not None:
        v = load_voice(voice); v = v[:N]; y[:len(v)] += v * 1.25
    fo = int(0.5 * SR); y[-fo:] *= np.linspace(1, 0, fo)
    y = np.tanh(y * 1.05); y = y / (np.max(np.abs(y)) + 1e-9) * 0.9
    st = (np.stack([y, y], 1) * 32767).astype(np.int16)
    with wave.open(out_wav, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(st.tobytes())

