"""Free offline voice (Kokoro). say(lines) -> list of (wav_path, seconds), cached by text."""
import hashlib, os, numpy as np, soundfile as sf

MODEL = os.environ.get('KOKORO_DIR', '/home/claude/tts')
VOICE = os.environ.get('OBBY_VOICE', 'am_puck')
SPEED = float(os.environ.get('OBBY_SPEED', '1.08'))
CACHE = '/home/claude/obbyday/cache/tts'
_k = None

def _kok():
    global _k
    if _k is None:
        from kokoro_onnx import Kokoro
        _k = Kokoro(f'{MODEL}/kokoro-v1.0.onnx', f'{MODEL}/voices-v1.0.bin')
    return _k

def say(line):
    os.makedirs(CACHE, exist_ok=True)
    p = f"{CACHE}/{hashlib.md5((VOICE + str(SPEED) + line).encode()).hexdigest()}.wav"
    if not os.path.exists(p):
        a, sr = _kok().create(line, voice=VOICE, speed=SPEED, lang='en-us')
        a = a.astype(np.float32); nz = np.where(np.abs(a) > 0.01)[0]
        if len(nz): a = a[max(0, nz[0] - 240): nz[-1] + 2400]
        sf.write(p, a, sr)
    info = sf.info(p)
    return p, info.frames / info.samplerate
