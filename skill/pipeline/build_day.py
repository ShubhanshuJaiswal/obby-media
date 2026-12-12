"""Build every video in a day's plan.  python3 -I build_day.py <plan.json> [--only S1,L2]

Writes /home/claude/obbyday/final/<id>.mp4 (+ <id>_thumb.jpg for long videos) and final/manifest.json.
Every render is cached by its spec, so running it again resumes where it stopped.
"""
import json, os, sys, subprocess, hashlib, re
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import audio, tts

WORK = '/home/claude/obbyday'; BUILD = f'{WORK}/build'; FINAL = f'{WORK}/final'
os.makedirs(BUILD, exist_ok=True); os.makedirs(FINAL, exist_ok=True)
WEB = f'{HERE}/web'
ENC = ['-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', '30', '-g', '60']

def sh(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0: raise RuntimeError(' '.join(cmd[:6]) + '\n' + r.stderr[-2000:])
    return r.stdout

def h(o): return hashlib.md5(json.dumps(o, sort_keys=True).encode()).hexdigest()[:12]

def spec_file(spec):
    p = f'{BUILD}/spec_{h(spec)}.json'; json.dump(spec, open(p, 'w')); return p

def meta(spec):
    p = f'{BUILD}/meta_{h(spec)}.json'
    if not os.path.exists(p): open(p, 'w').write(sh(['node', f'{WEB}/render.mjs', 'meta', spec_file(spec)]))
    return json.load(open(p))

def render(spec):
    out = f'{BUILD}/clip_{h(spec)}.mp4'
    if not os.path.exists(out):
        print('  render', out, flush=True); sh(['node', f'{WEB}/render.mjs', 'video', spec_file(spec), out, '2'])
    return out, json.load(open(out.replace('.mp4', '.meta.json')))

def still(spec, t, out):
    pre = f'{BUILD}/still_{h(spec)}'
    sh(['node', f'{WEB}/render.mjs', 'stills', spec_file(spec), str(t), pre])
    os.replace(f'{pre}_{t}.jpg' if os.path.exists(f'{pre}_{t}.jpg') else f'{pre}_{int(t)}.jpg', out)

def resolve(at, m):
    if isinstance(at, (int, float)): return float(at)
    g = re.match(r'^(o(\d+)(end)?|fail(\d*)|finish|choice(\d+))([+-]\d+(?:\.\d+)?)?$', at)
    if not g: return 0.0
    if g.group(2) is not None: base = m['marks'][int(g.group(2))]['end' if g.group(3) else 'start']
    elif g.group(1).startswith('fail'): ft = m['failTimes']; i = int(g.group(4) or 0); base = ft[i] if i < len(ft) else 0
    elif g.group(1) == 'finish': base = m['tFinish']
    else: mk = m['marks'][int(g.group(5))]; base = mk.get('choiceAt', mk['start'])
    return base + (float(g.group(6)) if g.group(6) else 0.0)

def place_lines(lines, m, start=0.5, gap=0.3):
    """-> [(t, wav, dur, text)] with no overlaps"""
    out, cur = [], start
    for ln in lines:
        text, at = (ln, None) if isinstance(ln, str) else (ln['text'], ln.get('at'))
        wav, d = tts.say(text)
        t = max(cur, resolve(at, m)) if at is not None else cur
        out.append((t, wav, d, text)); cur = t + d + gap
    return out, cur

def voice_track(placed, duration, path):
    y = np.zeros(int(duration * 24000) + 24000, np.float32)
    for t, wav, d, _ in placed:
        a, sr = sf.read(wav, dtype='float32'); i = int(t * sr); y[i:i + len(a)] += a[:len(y) - i]
    sf.write(path, y[:int(duration * 24000)], 24000)

def mux(video, wav, out, kbps=None):
    v = ['-c:v', 'copy'] if not kbps else ['-c:v', 'libx264', '-preset', 'veryfast', '-b:v', f'{kbps}k', '-maxrate', f'{int(kbps*1.3)}k', '-bufsize', f'{kbps*2}k', '-pix_fmt', 'yuv420p']
    tmp = out.replace('.mp4', '.tmp.mp4')
    sh(['ffmpeg', '-y', '-v', 'error', '-i', video, '-i', wav, '-map', '0:v', '-map', '1:a', *v, '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', tmp])
    os.replace(tmp, out)

def thumbnail(img_path, text, out, accent='#ffc83a'):
    from PIL import Image, ImageDraw, ImageFont, ImageEnhance
    im = Image.open(img_path).convert('RGB').resize((1280, 720))
    im = ImageEnhance.Color(im).enhance(1.35); im = ImageEnhance.Contrast(im).enhance(1.1)
    d = ImageDraw.Draw(im); font = f'{HERE}/web/fonts/ArchivoBlack-Regular.ttf'
    lines = text.upper().split('\n'); size = 118 if max(len(l) for l in lines) <= 11 else 92
    f = ImageFont.truetype(font, size); y = 40
    for i, ln in enumerate(lines):
        d.text((48, y), ln, font=f, fill=accent if i == 0 else '#ffffff', stroke_width=12, stroke_fill='#0b0b14'); y += int(size * 1.12)
    d.rectangle([0, 0, 1279, 719], outline=accent, width=14)
    im.save(out, quality=92)


POOLS = {1: ['gap', 'gap', 'stairs', 'beam'], 2: ['gap', 'stairs', 'beam', 'vanish', 'spinner'], 3: ['gap', 'beam', 'vanish', 'spinner', 'glass', 'ferry', 'pad'],
         4: ['gap', 'beam', 'vanish', 'spinner', 'glass', 'ferry', 'pad', 'stairs'], 5: ['vanish', 'spinner', 'glass', 'ferry', 'pad', 'beam']}
def expand(st, seed):
    """stage 'fill': N appends N extra obstacles (seeded) after the scripted ones, with a checkpoint in the middle."""
    n = int(st.get('fill', 0))
    if not n: return st
    import random; r = random.Random(seed); pool = POOLS[max(1, min(5, int(st.get('level', 2))))]
    extra = []; last = st['obstacles'][-1]['type'] if st['obstacles'] else None
    for i in range(n):
        if i == n // 2: extra.append({'type': 'checkpoint'}); last = 'checkpoint'; continue
        t = r.choice([p for p in pool if p != last]); last = t
        o = {'type': t}
        if t == 'gap' and r.random() < 0.3: o['wide'] = True
        if t in ('beam', 'stairs') and r.random() < 0.25: o['nearMiss'] = True
        extra.append(o)
    st = dict(st); st['obstacles'] = list(st['obstacles']) + extra; return st

HERO_SKINS = [
    {'cap': '#16c7b0', 'shirt': '#ff7a1a', 'pants': '#23314f'},
]

def short(item, day_seed):
    spec = {'w': 1080, 'h': 1920, 'theme': item['theme'], 'seed': item.get('seed', day_seed), 'hud': item.get('hud', {'label': 'STAGE 1'}),
            'obstacles': item['obstacles'], 'captions': item.get('captions', []), 'hero': item.get('hero', HERO_SKINS[0]),
            'intro': item.get('intro', 0.6), 'outro': item.get('outro', 2.6)}
    clip, m = render(spec)
    wav = f'{BUILD}/{item["id"]}.wav'
    audio.mix(wav, m['duration'], [(0, m['duration'] + 0.5, item['theme'])], [(e['t'], e['kind']) for e in m['events']], seed=spec['seed'])
    out = f'{FINAL}/{item["id"]}.mp4'; mux(clip, wav, out)
    return {'duration': m['duration']}

def long(item, day_seed):
    stages = [expand(st, day_seed * 100 + i) for i, st in enumerate(item['stages'])]; n = len(stages); theme0 = item.get('theme', stages[0].get('theme', 'lava'))
    clips = []  # (path, meta, placed_lines, theme)
    for i, st in enumerate(stages):
        spec = {'w': 1280, 'h': 720, 'theme': st.get('theme', theme0), 'seed': st.get('seed', day_seed * 100 + i + 1),
                'hud': st.get('hud', {'label': f'STAGE {i + 1}', 'sub': f'/{n}'}), 'obstacles': st['obstacles'],
                'captions': st.get('captions', []), 'hero': item.get('hero', HERO_SKINS[0]), 'intro': 0.8, 'outro': 2.4}
        m = meta(spec)
        placed, end = place_lines(st.get('narration', []), m)
        spec['minDuration'] = round(max(end + 0.6, m['tFinish'] + 2.0), 2)
        path, m = render(spec)
        clips.append((path, m, placed, spec['theme'], spec))
    # teaser: fail moments from the second half first, then finishes
    cands = []
    for k in range(n - 1, -1, -1):
        p, m, _, th, _ = clips[k]
        for ft in m['failTimes']: cands.append((k, max(0, ft - 1.7), ft + 0.8))
    for k in range(n - 1, -1, -1):
        p, m, _, th, _ = clips[k]; cands.append((k, max(0, m['tFinish'] - 1.6), m['tFinish'] + 0.9))
    hook_placed, hook_end = place_lines(item.get('hook', []), {'marks': [], 'failTimes': [], 'tFinish': 0}, start=0.25, gap=0.2)
    need = max(6.0, hook_end + 0.4); cuts, tot = [], 0.0
    for c in cands:
        if tot >= need: break
        cuts.append(c); tot += c[2] - c[1]
    segs, offset, events, sections, placed_all, chapters = [], 0.0, [], [], [], []
    for j, (k, a, b) in enumerate(cuts):
        out = f'{BUILD}/teaser_{h([clips[k][0], a, b])}.mp4'
        if not os.path.exists(out): sh(['ffmpeg', '-y', '-v', 'error', '-ss', f'{a:.3f}', '-i', clips[k][0], '-t', f'{b - a:.3f}', '-an', *ENC, out])
        d = float(sh(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]))
        segs.append(out)
        events += [(e['t'] - a + offset, e['kind']) for e in clips[k][1]['events'] if a <= e['t'] < b and e['kind'] != 'step']
        offset += d
    sections.append((0, offset, theme0))
    placed_all += [(t, w, d, x) for t, w, d, x in hook_placed]
    for i, (p, m, placed, th, spec) in enumerate(clips):
        chapters.append((offset, stages[i].get('chapter') or spec['hud']['label'].title()))
        segs.append(p); sections.append((offset, offset + m['duration'], th))
        events += [(e['t'] + offset, e['kind']) for e in m['events']]
        placed_all += [(t + offset, w, d, x) for t, w, d, x in placed]
        offset += m['duration']
    total = offset
    lst = f'{BUILD}/{item["id"]}_list.txt'; open(lst, 'w').write('\n'.join(f"file '{s}'" for s in segs))
    silent = f'{BUILD}/{item["id"]}_silent.mp4'; sh(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', silent])
    vw = f'{BUILD}/{item["id"]}_voice.wav'; voice_track(placed_all, total, vw)
    wav = f'{BUILD}/{item["id"]}.wav'
    audio.mix(wav, total, sections, events, voice=vw, voice_spans=[(t, t + d) for t, _, d, _ in placed_all], seed=day_seed)
    kbps = int(min(2400, 88 * 8192 / total - 170))
    out = f'{FINAL}/{item["id"]}.mp4'; mux(silent, wav, out, kbps=kbps)
    # thumbnail
    th = item.get('thumb', {}); k = th.get('stage', n - 1); spec = dict(clips[k][4]); spec.update(hud=False, captions=[], camMode=th.get('cam', 'front'))
    at = round(resolve(th.get('at', 'fail0-0.75' if clips[k][1]['failTimes'] else 'finish-1.0'), clips[k][1]), 2)
    img = f'{BUILD}/{item["id"]}_thumbsrc.jpg'; still(spec, at, img)
    thumbnail(img, th.get('text', item['title'][:24]), f'{FINAL}/{item["id"]}_thumb.jpg', th.get('accent', '#ffc83a'))
    chap = '\n'.join(f'{int(t // 60)}:{int(t % 60):02d} {name}' for t, name in [(0, 'Intro')] + chapters)
    return {'duration': round(total, 1), 'chapters': chap}

def estimate(item, day_seed):
    stages = [expand(st, day_seed * 100 + i) for i, st in enumerate(item['stages'])]; n = len(stages); theme0 = item.get('theme', stages[0].get('theme', 'lava')); tot = 0
    _, hook_end = place_lines(item.get('hook', []), {'marks': [], 'failTimes': [], 'tFinish': 0}, start=0.25, gap=0.2); tot += max(6.0, hook_end + 0.4) + 1
    for i, st in enumerate(stages):
        spec = {'w': 1280, 'h': 720, 'theme': st.get('theme', theme0), 'seed': st.get('seed', day_seed * 100 + i + 1),
                'hud': st.get('hud', {'label': f'STAGE {i + 1}', 'sub': f'/{n}'}), 'obstacles': st['obstacles'],
                'captions': st.get('captions', []), 'hero': item.get('hero', HERO_SKINS[0]), 'intro': 0.8, 'outro': 2.4}
        m = meta(spec); _, end = place_lines(st.get('narration', []), m)
        d = max(end + 0.6, m['tFinish'] + 2.0, m['duration']); tot += d
        print(f"   stage {i+1}: {d:5.1f}s (course {m['tFinish']:.1f}s, voice ends {end:.1f}s, fails {len(m['failTimes'])})")
    return tot

if __name__ == '__main__':
    plan = json.load(open(sys.argv[1])); only = None
    if '--estimate' in sys.argv:
        for item in plan.get('long', []):
            print(item['id'], item['title']); t = estimate(item, int(plan.get('seed', 1)) + sum(map(ord, item['id'])))
            print(f"   TOTAL {int(t // 60)}:{int(t % 60):02d}")
        for item in plan.get('shorts', []):
            spec = {'w': 1080, 'h': 1920, 'theme': item['theme'], 'seed': item.get('seed', int(plan.get('seed', 1)) + sum(map(ord, item['id']))), 'hud': item.get('hud', {'label': 'STAGE 1'}),
                    'obstacles': item['obstacles'], 'captions': item.get('captions', []), 'hero': item.get('hero', HERO_SKINS[0]), 'intro': item.get('intro', 0.6), 'outro': item.get('outro', 2.6)}
            print(item['id'], f"{meta(spec)['duration']:.1f}s", item['title'])
        sys.exit()
    if '--only' in sys.argv: only = sys.argv[sys.argv.index('--only') + 1].split(',')
    seed = int(plan.get('seed', 1)); man_p = f'{FINAL}/manifest.json'
    man = json.load(open(man_p)) if os.path.exists(man_p) else {}
    for item in plan.get('shorts', []) + plan.get('long', []):
        if only and item['id'] not in only: continue
        print('build', item['id'], flush=True)
        info = (long if item.get('stages') else short)(item, seed + sum(map(ord, item['id'])))
        desc = item.get('description', '').replace('{CHAPTERS}', info.get('chapters', ''))
        man[item['id']] = {'type': 'video' if item.get('stages') else 'short', 'file': f'{item["id"]}.mp4',
                           'thumb': f'{item["id"]}_thumb.jpg' if item.get('stages') else None, 'title': item['title'],
                           'description': desc, 'tags': item.get('tags', []), 'publishAt': item.get('publishAt'), **info}
        json.dump(man, open(man_p, 'w'), indent=1)
        print('  ok', item['id'], info.get('duration'), flush=True)
